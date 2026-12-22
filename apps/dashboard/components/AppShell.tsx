'use client';

import {
  BarChart3,
  Bell,
  BellRing,
  Boxes,
  Building2,
  CircleUserRound,
  CreditCard,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Megaphone,
  Moon,
  Settings,
  Sparkles,
  Sun,
  Tag,
  Trash2,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ConnectionIndicator } from '@/components/ConnectionIndicator';
import { Toast } from '@/components/ui';
import { setSelectedBranchId, useSelectedBranchId } from '@/lib/branch';
import {
  api,
  asPage,
  getStoredUser,
  getToken,
  logout,
  patch,
  restoreSession,
  SESSION_EVENT,
} from '@/lib/api';
import { CONNECTION_TOAST_EVENT } from '@/lib/connectivity';
import {
  currentPushPermission,
  detachPushFromAccount,
  enablePushNotifications,
  getPushStatus,
  syncPushSubscription,
  type PushPermission,
  type PushStatus,
} from '@/lib/push';
import { useRealtime } from '@/lib/realtime';
import { readThemePreference, themeIsDark, toggleTheme } from '@/lib/theme';
import type { Role, SessionUser } from '@/lib/types';
import {
  enumLabel,
  localizeNotificationMessage,
  localizeNotificationTitle,
  useI18n,
} from '@/lib/i18n';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ size?: number }>;
  roles?: Role[];
}

interface BranchOption {
  id: string;
  name: string;
  code: string;
  city: string;
  status: string;
}

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  isRead: boolean;
  data?: { orderId?: string } | null;
}

const mainNav: NavItem[] = [
  { label: 'Overview', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Orders', href: '/orders', icon: Boxes },
  { label: 'History', href: '/history', icon: History },
  { label: 'Cleaning', href: '/washing', icon: Sparkles, roles: ['OPERATOR', 'MANAGER', 'ADMIN'] },
  { label: 'Deliveries', href: '/deliveries', icon: Truck, roles: ['DELIVERY', 'MANAGER', 'ADMIN'] },
  { label: 'Payments', href: '/payments', icon: CreditCard, roles: ['MANAGER', 'ADMIN'] },
];

const manageNav: NavItem[] = [
  { label: 'Customers', href: '/customers', icon: CircleUserRound, roles: ['ADMIN'] },
  { label: 'Branches', href: '/branches', icon: Building2, roles: ['ADMIN'] },
  { label: 'Services', href: '/services', icon: Tag, roles: ['ADMIN'] },
  { label: 'Promotions', href: '/promotions', icon: Megaphone, roles: ['ADMIN'] },
  { label: 'Team', href: '/team', icon: Users, roles: ['MANAGER', 'ADMIN'] },
  { label: 'Expenses', href: '/expenses', icon: Wallet, roles: ['MANAGER', 'ADMIN'] },
  { label: 'Reports', href: '/reports', icon: BarChart3, roles: ['MANAGER', 'ADMIN'] },
  { label: 'Settings', href: '/settings', icon: Settings },
];

function visible(items: NavItem[], role?: Role) {
  return items.filter((item) => !item.roles || (role && item.roles.includes(role)));
}

const ROLE_HOME: Record<string, string> = {
  ADMIN: '/dashboard',
  MANAGER: '/dashboard',
  OPERATOR: '/washing',
  DELIVERY: '/deliveries',
};

export function homeForRole(role?: string): string {
  if (!role) return '/dashboard';
  return ROLE_HOME[role] ?? '/dashboard';
}

function canAccessPath(role: Role | undefined, pathname: string): boolean {
  if (!role) return false;
  if (role === 'ADMIN') return true;
  if (role === 'CUSTOMER') return false;
  const allowed: Record<string, string[]> = {
    MANAGER: ['/dashboard', '/orders', '/history', '/washing', '/deliveries', '/payments', '/team', '/expenses', '/reports', '/settings'],
    OPERATOR: ['/dashboard', '/orders', '/history', '/washing', '/settings'],
    DELIVERY: ['/dashboard', '/orders', '/history', '/deliveries', '/settings'],
  };
  const paths = allowed[role] ?? [];
  return paths.some((p) => pathname === p || pathname.startsWith(p + '/'));
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { lang, t } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [dark, setDark] = useState(false);
  const [pushPermission, setPushPermission] = useState<PushPermission>('unsupported');
  const [pushBusy, setPushBusy] = useState(false);
  const [pushNote, setPushNote] = useState<string | null>(null);
  const [pushStatus, setPushStatus] = useState<PushStatus | null>(null);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const selectedBranchId = useSelectedBranchId();
  const [connectionToast, setConnectionToast] = useState<{
    message: string;
    error?: boolean;
  } | null>(null);

  useEffect(() => {
    setDark(themeIsDark(readThemePreference()));
  }, []);

  useEffect(() => {
    setPushPermission(currentPushPermission());
  }, []);

  useEffect(() => {
    if (!user) {
      setPushStatus(null);
      return;
    }
    let active = true;
    const connect = async () => {
      if (currentPushPermission() === 'granted') {
        await syncPushSubscription().catch(() => undefined);
      }
      const status = await getPushStatus().catch(() => null);
      if (active) setPushStatus(status);
    };
    void connect();
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; url?: string } | null;
      if (data?.type === 'listro:push-click' && data.url) router.push(data.url);
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [router]);

  useEffect(() => {
    let clearTimer: number | null = null;
    const onToast = (event: Event) => {
      const detail = (
        event as CustomEvent<{ message?: string; error?: boolean }>
      ).detail;
      if (!detail?.message) return;
      if (clearTimer !== null) window.clearTimeout(clearTimer);
      setConnectionToast({ message: detail.message, error: detail.error });
      clearTimer = window.setTimeout(() => setConnectionToast(null), 3200);
    };

    window.addEventListener(CONNECTION_TOAST_EVENT, onToast);
    return () => {
      window.removeEventListener(CONNECTION_TOAST_EVENT, onToast);
      if (clearTimer !== null) window.clearTimeout(clearTimer);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const syncSession = () => {
      const token = getToken();
      if (!token) {
        setUser(null);
        setAuthReady(false);
        router.replace('/login');
        return;
      }
      const stored = getStoredUser<SessionUser>();
      setUser(stored);
      if (stored?.role) setAuthReady(true);
    };

    syncSession();
    window.addEventListener(SESSION_EVENT, syncSession);
    void restoreSession().then((valid) => {
      if (!active) return;
      if (!getToken()) {
        setUser(null);
        setAuthReady(false);
        router.replace('/login');
        return;
      }
      const stored = getStoredUser<SessionUser>();
      setUser(stored);
      if (!valid || !stored?.role) {
        setAuthReady(false);
        router.replace('/login');
        return;
      }
      setAuthReady(true);
    });

    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) syncSession();
    };
    window.addEventListener('pageshow', onPageShow);

    return () => {
      active = false;
      window.removeEventListener(SESSION_EVENT, syncSession);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [router]);

  useEffect(() => {
    if (!authReady || !user?.role) return;
    if (user.role === 'CUSTOMER') {
      void logout();
      router.replace('/login');
      return;
    }
    if (!canAccessPath(user.role, pathname)) {
      router.replace(homeForRole(user.role));
    }
  }, [authReady, user?.role, pathname, router]);

  useEffect(() => {
    if (user?.role !== 'ADMIN') {
      setBranches([]);
      return;
    }
    let active = true;
    api<unknown>('/branches?limit=100')
      .then((result) => {
        if (active) setBranches(asPage<BranchOption>(result).items);
      })
      .catch(() => {
        if (active) setBranches([]);
      });
    return () => {
      active = false;
    };
  }, [user?.role]);

  const loadNotifications = useCallback(async () => {
    if (!getToken()) return;
    try {
      const result = await api<{ items: NotificationItem[]; unreadCount: number }>(
        '/notifications?limit=5',
      );
      setNotifications(result.items);
      setUnreadCount(result.unreadCount);
    } catch {
      setNotifications([]);
      setUnreadCount(0);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useRealtime((message) => {
    if (message.type === 'notification') void loadNotifications();
  });

  async function openNotification(item: NotificationItem) {
    setNotificationsOpen(false);
    if (!item.isRead) {
      setNotifications((current) =>
        current.map((notification) =>
          notification.id === item.id ? { ...notification, isRead: true } : notification,
        ),
      );
      setUnreadCount((current) => Math.max(0, current - 1));
      try {
        await patch(`/notifications/${item.id}/read`, {});
      } catch {
        void loadNotifications();
      }
    }
    const orderId = typeof item.data?.orderId === 'string' ? item.data.orderId : null;
    router.push(orderId ? `/orders?order=${encodeURIComponent(orderId)}` : '/orders');
  }

  async function markAllRead() {
    setNotifications((current) => current.map((item) => ({ ...item, isRead: true })));
    setUnreadCount(0);
    try {
      await patch('/notifications/read-all', {});
    } catch {
      void loadNotifications();
    }
  }

  async function clearAllNotifications() {
    if (notifications.length === 0) return;
    const confirmed = window.confirm(t('Clear all notifications? This cannot be undone.'));
    if (!confirmed) return;
    const previous = notifications;
    const previousUnread = unreadCount;
    setNotifications([]);
    setUnreadCount(0);
    try {
      await api('/notifications', { method: 'DELETE' });
    } catch {
      setNotifications(previous);
      setUnreadCount(previousUnread);
    }
  }

  async function loadPushStatus() {
    try {
      setPushStatus(await getPushStatus());
    } catch {
      // The status is diagnostic only; never block the notifications panel.
    }
  }

  async function enablePush() {
    setPushBusy(true);
    setPushNote(null);
    try {
      const permission = await enablePushNotifications();
      setPushPermission(permission);
      if (permission === 'granted') {
        const status = await getPushStatus().catch(() => null);
        setPushStatus(status);
        if (status && status.total === 0) {
          setPushNote(
            t('This browser allowed notifications, but the server did not store it. Check that the dashboard and API point at the same database.'),
          );
        } else {
          setPushNote(t('This browser is connected.'));
        }
      } else if (permission === 'denied') {
        setPushNote(t('Notifications are blocked in your browser settings.'));
      }
    } catch (error) {
      setPushNote(error instanceof Error ? error.message : t('Could not enable notifications.'));
    } finally {
      setPushBusy(false);
    }
  }



  const initials = `${user?.firstName?.[0] ?? ''}${user?.lastName?.[0] ?? ''}`.toUpperCase() || 'L';
  const canSwitchBranch = user?.role === 'ADMIN';
  const assignedBranches = user?.role === 'ADMIN' ? [] : user?.branches ?? [];
  const selectedBranch = canSwitchBranch
    ? branches.find((branch) => branch.id === selectedBranchId) ?? null
    : assignedBranches[0] ?? null;
  const branchLabel = selectedBranch
    ? assignedBranches.length > 1
      ? t('{name} +{count} more', {
          name: selectedBranch.name,
          count: assignedBranches.length - 1,
        })
      : selectedBranch.name
    : canSwitchBranch
      ? t('All branches')
      : t('Your branch');

  function signOut() {
    if (!window.confirm(t('Sign out of this account?'))) return;
    const token = getToken();
    void detachPushFromAccount(token).catch(() => undefined);
    void logout();
    router.replace('/login');
  }

  function renderNav(items: NavItem[]) {
    return visible(items, user?.role).map((item) => {
      const Icon = item.icon;
      const active = pathname === item.href;
      return (
        <Link
          key={item.href}
          href={item.href}
          className={`nav-item${active ? ' active' : ''}`}
          onClick={() => setSidebarOpen(false)}
        >
          <Icon size={18} />
          {t(item.label)}
        </Link>
      );
    });
  }

  const roleAllowed = !!user?.role && user.role !== 'CUSTOMER' && canAccessPath(user.role, pathname);
  if (!authReady || !user || !roleAllowed) {
    return (
      <div className="shell" style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center' }}>
        <div className="loader" />
      </div>
    );
  }

  return (
    <div className="shell">
      <div
        className={`mobile-overlay${sidebarOpen ? ' show' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />
      <aside className={`sidebar${sidebarOpen ? ' open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">
            <Image src="/listro-icon.png" alt="Listro" width={40} height={40} priority />
          </div>
          <div>
            <div className="brand-name">Listro</div>
            <div className="brand-sub">{t('Shoe care OS')}</div>
          </div>
        </div>

        <nav className="nav">
          <div className="nav-section">{t('Workspace')}</div>
          {renderNav(mainNav)}
          <div className="nav-section">{t('Management')}</div>
          {renderNav(manageNav)}
        </nav>

        <div className="sidebar-footer">
          <div className="branch-chip">
            <strong>{branchLabel}</strong>
            <span>
              {selectedBranch
                ? [selectedBranch.code, selectedBranch.city].filter(Boolean).join(' - ')
                : canSwitchBranch
                  ? t('Network overview')
                  : t('Assigned workspace')}
            </span>
          </div>
          <div className="sidebar-copy">
            <span>© {new Date().getFullYear()} Listro</span>
            <span>{t('Powered by')} BFORA CREATIVE</span>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar-left">
            <button className="menu-button" onClick={() => setSidebarOpen(true)} aria-label={t('Open menu')}>
              <Menu size={21} />
            </button>
            {canSwitchBranch ? (
              <div className="branch-switcher">
                <Building2 size={16} />
                <select
                  className="branch-select"
                  aria-label={t('Switch branch')}
                  value={selectedBranchId ?? ''}
                  onChange={(event) => setSelectedBranchId(event.target.value || null)}
                >
                  <option value="">{t('All branches')}</option>
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name} ({branch.code})
                    </option>
                  ))}
                </select>
              </div>
            ) : selectedBranch ? (
              <div className="branch-switcher branch-static" title={branchLabel}>
                <Building2 size={16} />
                <strong>{branchLabel}</strong>
              </div>
            ) : null}
          </div>

          <div className="topbar-actions">
            <ConnectionIndicator />
            <button
              className="icon-button"
              onClick={() => setDark(toggleTheme())}
              aria-label={dark ? t('Switch to light mode') : t('Switch to dark mode')}
              aria-pressed={dark}
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <div style={{ position: 'relative' }}>
              <button
                className="icon-button"
                onClick={() => {
                  const next = !notificationsOpen;
                  setNotificationsOpen(next);
                  if (next) void loadPushStatus();
                }}
                aria-label={t('Notifications')}
              >
                <Bell size={18} />
                {unreadCount > 0 ? <span className="dot" /> : null}
              </button>
              {notificationsOpen ? (
                <div className="notification-panel">
                  <div className="card-title">
                    {t('Notifications')}
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      {unreadCount > 0 ? (
                        <button className="link-button" onClick={() => void markAllRead()}>
                          {t('Mark all read')}
                        </button>
                      ) : null}
                      {notifications.length > 0 ? (
                        <button
                          className="icon-button"
                          onClick={() => void clearAllNotifications()}
                          aria-label={t('Clear all notifications')}
                          title={t('Clear all notifications')}
                          style={{ width: 30, height: 30 }}
                        >
                          <Trash2 size={15} />
                        </button>
                      ) : null}
                    </span>
                  </div>
                  <div className="push-status-card">
                    {pushPermission === 'granted' ? (
                      <>
                        <span className="push-status-title">
                          <BellRing size={15} />
                          {pushStatus && pushStatus.total === 0
                            ? t('No device is connected yet')
                            : t('Push notifications are on')}
                        </span>
                        <span className="push-status-actions">
                          <button
                            className="link-button"
                            disabled={pushBusy}
                            onClick={() => void enablePush()}
                          >
                            {pushBusy ? t('Connecting…') : t('Reconnect this browser')}
                          </button>
                        </span>
                        {pushStatus ? (
                          <span className="push-status-note">
                            {pushStatus.total === 0
                              ? t('Allow notifications, then reconnect to finish pairing this browser.')
                              : pushStatus.total === 1
                                ? t('{count} device subscribed to this account.', { count: pushStatus.total })
                                : t('{count} devices subscribed to this account.', { count: pushStatus.total })}
                          </span>
                        ) : null}
                      </>
                    ) : pushPermission === 'unsupported' ? (
                      <span className="push-status-title">
                        {t('This browser does not support push notifications.')}
                      </span>
                    ) : pushPermission === 'denied' ? (
                      <span className="push-status-title">
                        {t('Notifications are blocked in your browser settings.')}
                      </span>
                    ) : (
                      <>
                        <span className="push-status-title">
                          <BellRing size={15} /> {t('Get alerts outside this tab')}
                        </span>
                        <button
                          className="btn btn-secondary push-enable"
                          disabled={pushBusy}
                          onClick={() => void enablePush()}
                        >
                          {pushBusy ? t('Enabling…') : t('Enable push')}
                        </button>
                      </>
                    )}
                    {pushNote ? <span className="push-status-note">{pushNote}</span> : null}
                  </div>
                  {notifications.length === 0 ? (
                    <p className="cell-muted">{t('You are all caught up.')}</p>
                  ) : (
                    notifications.map((item) => (
                      <button
                        key={item.id}
                        className={`notification-item${item.isRead ? '' : ' unread'}`}
                        onClick={() => void openNotification(item)}
                      >
                        <strong>{localizeNotificationTitle(item.title, lang)}</strong>
                        <span>{localizeNotificationMessage(item.message, lang)}</span>
                      </button>
                    ))
                  )}
                </div>
              ) : null}
            </div>
            <button className="icon-button" onClick={signOut} aria-label={t('Sign out')}>
              <LogOut size={18} />
            </button>
            <div className="profile">
              <div className="avatar">{initials}</div>
              <div className="profile-meta">
                <strong>{user?.firstName ?? t('User')} {user?.lastName ?? ''}</strong>
                <span>{user?.role ? enumLabel(user.role, lang) : t('Member')}</span>
              </div>
            </div>
          </div>
        </header>
        <main className="page">{children}</main>
      </div>
      {connectionToast ? <Toast {...connectionToast} /> : null}
    </div>
  );
}
