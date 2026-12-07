export type ConnectionQuality = 'good' | 'weak' | 'offline';

export interface ConnectionSnapshot {
  quality: ConnectionQuality;
  latencyMs: number | null;
  checkedAt: number;
}

export const CONNECTION_TOAST_EVENT = 'listro:toast';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1';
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
  listener(snapshot);
  return () => listeners.delete(listener);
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

  const online = () => void probeConnectivity();
  const offline = () => update('offline', null);
  window.addEventListener('online', online);
  window.addEventListener('offline', offline);
  void probeConnectivity();
  timer = window.setInterval(() => void probeConnectivity(), intervalMs);
}

export function stopConnectivity(): void {
  if (typeof window === 'undefined') return;
  if (timer !== null) window.clearInterval(timer);
  timer = null;
  started = false;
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
          message: success ? 'Account synced' : 'Sync failed',
          error: !success,
        },
      }),
    );
  }

  return success;
}
