export type ConnectionQuality = 'good' | 'weak' | 'offline';

export interface ConnectionSnapshot {
  quality: ConnectionQuality;
  latencyMs: number | null;
  checkedAt: number;
}

export const CONNECTION_TOAST_EVENT = 'listro:toast';

import { tCurrent } from './i18n/core';
import { API_BASE } from './config';

const HEALTH_URL = `${API_BASE}/health`;

let snapshot: ConnectionSnapshot = {
  quality: 'good',
  latencyMs: null,
  checkedAt: 0,
};

const listeners = new Set<(value: ConnectionSnapshot) => void>();
let timer: number | null = null;
let started = false;
let activeProbe: Promise<ConnectionQuality> | null = null;

const onOnline = () => {
  if (typeof document === 'undefined' || !document.hidden) void probeConnectivity();
};
const onOffline = () => update('offline', null);

function emit(): void {
  listeners.forEach((listener) => listener(snapshot));
}

function update(quality: ConnectionQuality, latencyMs: number | null): void {
  snapshot = { quality, latencyMs, checkedAt: Date.now() };
  emit();
}

function classify(latencyMs: number): ConnectionQuality {
  return latencyMs > 2500 ? 'weak' : 'good';
}

export function getConnectivity(): ConnectionSnapshot {
  return snapshot;
}

export function subscribeConnectivity(
  listener: (value: ConnectionSnapshot) => void,
): () => void {
  listeners.add(listener);
  if (listeners.size === 1) startConnectivity();
  listener(snapshot);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) stopConnectivity();
  };
}

export async function probeConnectivity(
  timeoutMs = 6000,
): Promise<ConnectionQuality> {
  if (typeof window === 'undefined') return snapshot.quality;
  if (activeProbe) return activeProbe;

  const attempt = (async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      update('offline', null);
      return 'offline' as ConnectionQuality;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
    const startedAt = performance.now();
    try {
      const response = await fetch(HEALTH_URL, {
        signal: controller.signal,
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      const elapsed = Math.round(performance.now() - startedAt);
      const quality = response.ok ? classify(elapsed) : 'weak';
      update(quality, elapsed);
      return quality;
    } catch {
      update('offline', null);
      return 'offline' as ConnectionQuality;
    } finally {
      window.clearTimeout(timeout);
    }
  })();

  activeProbe = attempt;
  try {
    return await attempt;
  } finally {
    if (activeProbe === attempt) activeProbe = null;
  }
}

export function startConnectivity(intervalMs = 15000): void {
  if (typeof window === 'undefined' || started) return;
  started = true;

  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
  void probeConnectivity();
  timer = window.setInterval(() => {
    if (typeof document === 'undefined' || !document.hidden) void probeConnectivity();
  }, intervalMs);
}

export function stopConnectivity(): void {
  if (typeof window === 'undefined') return;
  if (timer !== null) window.clearInterval(timer);
  timer = null;
  started = false;
  window.removeEventListener('online', onOnline);
  window.removeEventListener('offline', onOffline);
}

export function reportApiResponse(latencyMs: number): void {
  update(classify(latencyMs), Math.round(latencyMs));
}

export function reportApiFailure(): void {
  update('offline', null);
}

export async function runSyncFeedback(
  action: () => Promise<unknown>,
): Promise<boolean> {
  let failure: unknown = null;
  try {
    await action();
  } catch (error) {
    failure = error;
  }

  const quality =
    failure && snapshot.quality === 'offline'
      ? snapshot.quality
      : await probeConnectivity();
  const success = failure === null && quality === 'good';

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(CONNECTION_TOAST_EVENT, {
        detail: {
          message: success ? tCurrent('Account synced') : tCurrent('Sync failed'),
          error: !success,
        },
      }),
    );
  }

  return success;
}
