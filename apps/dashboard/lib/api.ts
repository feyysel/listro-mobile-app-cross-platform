import { clearSelectedBranch, getSelectedBranchId } from './branch';
import { reportApiFailure, reportApiResponse } from './connectivity';
import { localizeError, tCurrent } from './i18n/core';
import { API_BASE } from './config';

export { API_BASE } from './config';

const ACCESS_KEY = 'listro_access_token';
const REFRESH_KEY = 'listro_refresh_token';
const USER_KEY = 'listro_user';

export const SESSION_EVENT = 'listro:session';

interface TokenResponse {
  accessToken: string;
  refreshToken?: string;
}

interface MeResponse {
  id: string;
  firstName: string;
  lastName: string | null;
  email: string;
  role: string;
  customer?: { id: string } | null;
  employee?: {
    id: string;
    branchMemberships?: Array<{
      branchId: string;
      branch?: { id: string; name: string; code: string; city?: string } | null;
    }> | null;
  } | null;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

function notifySession(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SESSION_EVENT));
  }
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(ACCESS_KEY);
}

export function getRefreshToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(REFRESH_KEY);
}

export function setSession(
  token: string,
  user: unknown,
  refreshToken?: string | null,
): void {
  window.localStorage.setItem(ACCESS_KEY, token);
  if (refreshToken) {
    window.localStorage.setItem(REFRESH_KEY, refreshToken);
  } else {
    window.localStorage.removeItem(REFRESH_KEY);
  }
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
  clearGetCache();
  notifySession();
}

export function getStoredUser<T>(): T | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(ACCESS_KEY);
  window.localStorage.removeItem(REFRESH_KEY);
  window.localStorage.removeItem(USER_KEY);
  clearGetCache();
  notifySession();
}

let refreshInFlight: Promise<boolean> | null = null;

export async function refreshAccessToken(): Promise<boolean> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return false;
  if (refreshInFlight) return refreshInFlight;

  const attempt = (async () => {
    const startedAt = Date.now();
    try {
      const response = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refreshToken }),
        cache: 'no-store',
      });
      reportApiResponse(Date.now() - startedAt);
      if (!response.ok) return false;
      const result = (await response.json()) as TokenResponse;
      if (!result.accessToken) return false;
      setSession(
        result.accessToken,
        getStoredUser<unknown>() ?? {},
        result.refreshToken ?? refreshToken,
      );
      return true;
    } catch {
      reportApiFailure();
      return false;
    }
  })().finally(() => {
    refreshInFlight = null;
  });

  refreshInFlight = attempt;
  return attempt;
}

function normalizeUser(me: MeResponse): Record<string, unknown> {
  return {
    id: me.id,
    firstName: me.firstName,
    lastName: me.lastName,
    email: me.email,
    role: me.role,
    customerId: me.customer?.id ?? null,
    employeeId: me.employee?.id ?? null,
    branchIds:
      me.employee?.branchMemberships?.map((member) => member.branchId) ?? [],
    branches:
      me.employee?.branchMemberships
        ?.map((member) => member.branch)
        .filter((branch): branch is NonNullable<typeof branch> => Boolean(branch)) ?? [],
  };
}

export async function restoreSession(): Promise<boolean> {
  if (typeof window === 'undefined' || !getToken()) return false;
  try {
    const me = await api<MeResponse>('/me');
    const token = getToken();
    if (!token) return false;
    setSession(token, normalizeUser(me), getRefreshToken());
    return true;
  } catch (caught) {
    if (caught instanceof ApiError && caught.status === 401) clearSession();
    return getToken() !== null;
  }
}

export async function logout(): Promise<void> {
  const token = getToken();
  const refreshToken = getRefreshToken();
  clearSelectedBranch();
  if (token && refreshToken) {
    try {
      await fetch(`${API_BASE}/auth/logout`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ refreshToken }),
        cache: 'no-store',
      });
    } catch {
      reportApiFailure();
    }
  }
  clearSession();
}

async function readPayload(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function failureMessage(payload: unknown, status: number): string {
  if (typeof payload === 'object' && payload !== null && 'message' in payload) {
    const message = (payload as { message: unknown }).message;
    const raw = Array.isArray(message)
      ? message.join(', ')
      : String(message);
    return localizeError(raw);
  }
  return tCurrent('Request failed with status {status}', { status });
}

const inflightGets = new Map<string, Promise<unknown>>();
const getCache = new Map<string, { at: number; value: unknown }>();
const GET_CACHE_TTL = 15_000;

function clearGetCache(): void {
  getCache.clear();
}

async function performRequest<T>(
  path: string,
  init: RequestInit,
  options: { auth?: boolean },
): Promise<T> {
  const authenticated =
    options.auth ??
    !['/auth/login', '/auth/register', '/auth/refresh'].includes(path);

  const send = async (): Promise<{ response: Response; payload: unknown }> => {
    const headers = new Headers(init.headers);
    headers.set('Accept', 'application/json');
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (authenticated) {
      const token = getToken();
      if (token) headers.set('Authorization', `Bearer ${token}`);
      const role = getStoredUser<{ role?: string }>()?.role;
      const branchId = getSelectedBranchId();
      if (branchId && role === 'ADMIN') {
        headers.set('x-branch-id', branchId);
      }
    }

    const startedAt = Date.now();
    let response: Response;
    try {
      response = await fetch(`${API_BASE}${path}`, {
        ...init,
        headers,
        cache: 'no-store',
      });
    } catch {
      reportApiFailure();
      throw new ApiError(
        tCurrent('No internet connection. Check your connection and try again.'),
        0,
      );
    }
    reportApiResponse(Date.now() - startedAt);
    return { response, payload: await readPayload(response) };
  };

  let { response, payload } = await send();
  if (authenticated && response.status === 401 && (await refreshAccessToken())) {
    ({ response, payload } = await send());
  }

  if (!response.ok) {
    if (authenticated && response.status === 401) clearSession();
    throw new ApiError(failureMessage(payload, response.status), response.status, payload);
  }

  return payload as T;
}

export async function api<T>(
  path: string,
  init: RequestInit = {},
  options: { auth?: boolean } = {},
): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();
  if (method !== 'GET') {
    clearGetCache();
    return performRequest<T>(path, init, options);
  }

  // Several widgets can ask for the same resource in one render pass. Share the
  // in-flight promise, and keep a short-lived cache cleared by any mutation.
  const key = [
    method,
    path,
    options.auth === false ? 'public' : getToken() ?? 'anonymous',
    getSelectedBranchId() ?? 'all',
  ].join('|');
  const cached = getCache.get(key);
  if (cached && Date.now() - cached.at < GET_CACHE_TTL) {
    return cached.value as T;
  }
  const existing = inflightGets.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  const request = performRequest<T>(path, init, options)
    .then((value) => {
      getCache.set(key, { at: Date.now(), value });
      return value;
    })
    .finally(() => {
      inflightGets.delete(key);
    });
  inflightGets.set(key, request);
  return request;
}

export function post<T>(path: string, body?: unknown): Promise<T> {
  return api<T>(path, {
    method: 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export function patch<T>(path: string, body?: unknown): Promise<T> {
  return api<T>(path, {
    method: 'PATCH',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export interface PageMeta { page: number; limit: number; total: number; pages: number; }
export interface PageResult<T> { items: T[]; meta: PageMeta; }

export function asPage<T>(payload: unknown, fallbackPage = 1, fallbackLimit = 10): PageResult<T> {
  if (Array.isArray(payload)) {
    const items = payload as T[];
    return { items, meta: { page: fallbackPage, limit: fallbackLimit, total: items.length, pages: 1 } };
  }
  if (payload && typeof payload === 'object') {
    const obj = payload as { items?: unknown; meta?: Partial<PageMeta> };
    if (Array.isArray(obj.items)) {
      const items = obj.items as T[];
      const meta = obj.meta ?? {};
      const limit = Number(meta.limit ?? fallbackLimit) || fallbackLimit;
      const total = Number(meta.total ?? items.length) || 0;
      const page = Number(meta.page ?? fallbackPage) || fallbackPage;
      const pages = Number(meta.pages ?? Math.max(1, Math.ceil(total / limit))) || 1;
      return { items, meta: { page, limit, total, pages } };
    }
  }
  return { items: [], meta: { page: fallbackPage, limit: fallbackLimit, total: 0, pages: 1 } };
}

export function asItems<T>(payload: unknown): T[] {
  return asPage<T>(payload).items;
}

export function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '' || value === false) continue;
    if (value === true) search.set(key, 'true');
    else search.set(key, String(value));
  }
  const s = search.toString();
  return s ? `?${s}` : '';
}
