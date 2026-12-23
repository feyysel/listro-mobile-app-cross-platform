'use client';

import { useEffect, useRef } from 'react';
import { clearGetCache, getToken, refreshAccessToken, SESSION_EVENT } from './api';
import { API_BASE } from './config';

export const DATA_EVENT = 'listro:data';

export interface RealtimeMessage {
  type: string;
  data: Record<string, unknown>;
}

type Handler = (message: RealtimeMessage) => void;

const handlers = new Set<Handler>();
let controller: AbortController | null = null;
let reconnectTimer: number | null = null;
let reconnectAttempts = 0;

function scheduleReconnect(): void {
  if (reconnectTimer !== null || handlers.size === 0 || !getToken()) return;
  const backoff = Math.min(30_000, 2_000 * 2 ** reconnectAttempts);
  reconnectAttempts = Math.min(reconnectAttempts + 1, 4);
  reconnectTimer = window.setTimeout(
    () => {
      reconnectTimer = null;
      void connect();
    },
    backoff + Math.floor(Math.random() * 500),
  );
}

function parseBlock(block: string): RealtimeMessage | null {
  let type = 'message';
  const dataLines: string[] = [];
  for (const line of block.split(/\r?\n/)) {
    if (line.startsWith('event:')) type = line.slice(6).trim();
    if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart());
  }
  if (dataLines.length === 0) return null;
  try {
    return { type, data: JSON.parse(dataLines.join('\n')) as Record<string, unknown> };
  } catch {
    return null;
  }
}

function disconnect(): void {
  if (reconnectTimer !== null) {
    window.clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  controller?.abort();
  controller = null;
  reconnectAttempts = 0;
}

async function connect(): Promise<void> {
  if (controller || typeof window === 'undefined' || handlers.size === 0) return;
  if (document.hidden) return;
  const token = getToken();
  if (!token) return;

  const abort = new AbortController();
  controller = abort;

  try {
    const response = await fetch(`${API_BASE}/events`, {
      headers: {
        Accept: 'text/event-stream',
        Authorization: `Bearer ${token}`,
      },
      signal: abort.signal,
      cache: 'no-store',
    });
    if (response.status === 401) {
      await refreshAccessToken();
      throw new Error('Session refreshed');
    }
    if (!response.ok || !response.body) throw new Error(`Realtime stream failed: ${response.status}`);

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (!abort.signal.aborted) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() ?? '';
      for (const block of blocks) {
        const message = parseBlock(block);
        if (!message) continue;
        if (message.type === 'ready') reconnectAttempts = 0;
        for (const handler of handlers) handler(message);
        if (message.type === 'notification') {
          clearGetCache();
          window.dispatchEvent(new CustomEvent(DATA_EVENT, { detail: message }));
        }
      }
    }
  } catch {
  } finally {
    if (controller === abort) controller = null;
    if (!abort.signal.aborted) scheduleReconnect();
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener(SESSION_EVENT, () => {
    if (!getToken()) disconnect();
    else void connect();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && getToken()) void connect();
  });
}

export function useRealtime(handler: Handler): void {
  const handlerRef = useRef(handler);
  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => {
    const wrapped: Handler = (message) => handlerRef.current(message);
    handlers.add(wrapped);
    void connect();
    return () => {
      handlers.delete(wrapped);
      if (handlers.size === 0) disconnect();
    };
  }, []);
}

export function useLiveRefresh(refresh: () => void | Promise<void>): void {
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  useEffect(() => {
    let timer: number | null = null;
    let pending = false;

    const flush = () => {
      timer = null;
      if (!pending || document.hidden) return;
      pending = false;
      void refreshRef.current();
    };
    const queue = () => {
      pending = true;
      if (document.hidden) return;
      if (timer !== null) return;
      timer = window.setTimeout(flush, 150);
    };
    const onVisible = () => {
      if (!document.hidden && pending && timer === null) {
        timer = window.setTimeout(flush, 0);
      }
    };

    window.addEventListener(DATA_EVENT, queue);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener(DATA_EVENT, queue);
      document.removeEventListener('visibilitychange', onVisible);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, []);
}
