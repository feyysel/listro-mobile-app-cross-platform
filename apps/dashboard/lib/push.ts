'use client';

import { API_BASE, api, getToken, post } from './api';
import { tCurrent } from './i18n/core';

export type PushPermission = 'unsupported' | 'default' | 'granted' | 'denied';

export interface PushStatus {
  total: number;
  platforms: Record<string, number>;
}

export interface TestPushResult {
  sent: boolean;
  subscriptions: number;
  delivered: number;
}

export function pushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function currentPushPermission(): PushPermission {
  if (!pushSupported()) return 'unsupported';
  return Notification.permission as PushPermission;
}

export async function registerPushWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!pushSupported()) return null;
  return navigator.serviceWorker.register('/sw.js');
}

export async function syncPushSubscription(): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== 'granted' || !getToken()) return false;

  await registerPushWorker();
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return false;

  await saveSubscription(subscription);
  return true;
}

export async function enablePushNotifications(): Promise<PushPermission> {
  if (!pushSupported()) return 'unsupported';

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission as PushPermission;

  const { publicKey } = await api<{ publicKey: string | null }>('/push/public-key');
  if (!publicKey) {
    throw new Error(tCurrent('Push notifications are not configured on the server yet.'));
  }
  const serverKey = urlBase64ToUint8Array(publicKey);

  await registerPushWorker();
  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (subscription && !sameApplicationServerKey(subscription, serverKey)) {
    // The browser is still holding a subscription from an older server key.
    await subscription.unsubscribe();
    subscription = null;
  }
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: serverKey as BufferSource,
    });
  }

  await saveSubscription(subscription);
  return 'granted';
}

export async function getPushStatus(): Promise<PushStatus> {
  return api<PushStatus>('/push/status');
}

export async function sendTestPush(): Promise<TestPushResult> {
  return post<TestPushResult>('/push/test', {});
}

/**
 * Stops sending to this browser while the user is signed out. The browser
 * subscription is kept so the next sign-in can re-attach it without prompting.
 */
export async function detachPushFromAccount(accessToken?: string | null): Promise<void> {
  const token = accessToken ?? getToken();
  if (!pushSupported() || !token) return;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;
    await fetch(`${API_BASE}/push/unsubscribe`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ token: subscription.endpoint }),
      keepalive: true,
      cache: 'no-store',
    });
  } catch {
    // Signing out should never be blocked by push cleanup.
  }
}

async function saveSubscription(subscription: PushSubscription): Promise<void> {
  const json = subscription.toJSON();
  await post('/push/subscribe', {
    platform: 'WEB',
    token: json.endpoint,
    keys: json.keys,
  });
}

function sameApplicationServerKey(
  subscription: PushSubscription,
  key: Uint8Array,
): boolean {
  const current = subscription.options.applicationServerKey;
  if (!current) return true;
  const bytes = new Uint8Array(current);
  if (bytes.length !== key.length) return false;
  return bytes.every((value, index) => value === key[index]);
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);

  for (let index = 0; index < raw.length; index += 1) {
    output[index] = raw.charCodeAt(index);
  }

  return output;
}
