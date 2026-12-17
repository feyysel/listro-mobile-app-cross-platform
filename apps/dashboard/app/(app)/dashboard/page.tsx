'use client';

import {
  ArrowUpRight,
  Banknote,
  Building2,
  CircleCheck,
  Clock3,
  Droplets,
  Package,
  RefreshCw,
  Sparkles,
  Truck,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { OrderDrawer } from '@/components/OrderDrawer';
import { MiniBars, RevenueChart, StatusDonut } from '@/components/Charts';
import { Card, dateTime, Empty, money, Skeleton, SkeletonBars, SkeletonList, SkeletonRows, StatusBadge, StatCard, Toast } from '@/components/ui';
import { api, asPage, getStoredUser, qs } from '@/lib/api';
import {
  setSelectedBranchId,
  useBranchRefresh,
  useSelectedBranchId,
} from '@/lib/branch';
import { runSyncFeedback } from '@/lib/connectivity';
import { useI18n } from '@/lib/i18n';
import { useLiveRefresh } from '@/lib/realtime';
import type {
  BranchOverview,
  DashboardMetrics,
  OrderSummary,
  Page as PageType,
  Role,
  SessionUser,
} from '@/lib/types';

type RevenueData = { byDay: Record<string, number>; total: number; count: number };
type ServiceDatum = { name: string; orders: number; revenue: number };

const activeStatuses = [
  'PLACED',
  'CONFIRMED',
  'DELIVERY_ASSIGNED',
  'PICKUP_IN_PROGRESS',
  'RECEIVED_AT_CENTER',
  'WASHING_IN_PROGRESS',
  'WASHING_COMPLETED',
  'READY_FOR_DELIVERY',
  'OUT_FOR_DELIVERY',
];

const roleLiveStatuses: Record<Role, string[]> = {
  CUSTOMER: activeStatuses,
  OPERATOR: ['RECEIVED_AT_CENTER', 'WASHING_IN_PROGRESS', 'WASHING_COMPLETED'],
  DELIVERY: [
    'DELIVERY_ASSIGNED',
    'PICKUP_IN_PROGRESS',
    'READY_FOR_DELIVERY',
    'OUT_FOR_DELIVERY',
  ],
  MANAGER: activeStatuses,
  ADMIN: activeStatuses,
};

const roleLiveSubtitles: Record<Role, string> = {
  CUSTOMER: 'Your orders that are still in progress',
  OPERATOR: 'Orders assigned to you at the cleaning bench',
  DELIVERY: 'Pickups and returns assigned to your route',
  MANAGER: 'Active work across your branch',
  ADMIN: 'Active work across all branches',
};

const roleOverviewCopy: Record<
  Role,
  { eyebrow: string; title: string; subtitle: string }
> = {
  CUSTOMER: {
    eyebrow: 'My overview',
    title: 'Track your orders at a glance.',
    subtitle: 'See what is active and what needs your attention.',
  },
  OPERATOR: {
    eyebrow: 'Cleaning overview',
    title: 'Your bench, clearly laid out.',
    subtitle: 'Focus on assigned shoes, in-progress work, and what needs finishing.',
  },
  DELIVERY: {
    eyebrow: 'Delivery overview',
    title: 'Your route at a glance.',
    subtitle: 'Pickups and returns that need your attention.',
  },
  MANAGER: {
    eyebrow: 'Branch overview',
    title: 'Good work starts with a clear view.',
    subtitle: 'Live status across orders, cleaning, pickups and revenue for your branch.',
  },
  ADMIN: {
    eyebrow: 'Network overview',
    title: 'Every branch, one clear view.',
    subtitle: 'Switch branches, spot pressure points, and keep the whole network moving.',
  },
};

function liveOrdersForRole(orders: OrderSummary[], role?: Role) {
  const statuses = role ? roleLiveStatuses[role] : activeStatuses;
  return orders.filter((order) => statuses.includes(order.status)).slice(0, 4);
}

export default function DashboardPage() {
  const { t } = useI18n();
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [revenue, setRevenue] = useState<RevenueData>({ byDay: {}, total: 0, count: 0 });
  const [services, setServices] = useState<ServiceDatum[]>([]);
  const [branchOverview, setBranchOverview] = useState<BranchOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);
  const [role, setRole] = useState<Role | undefined>(undefined);
  const selectedBranchId = useSelectedBranchId();

  const notify = useCallback((message: string, error?: boolean) => {
    setToast({ message, error });
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  const refresh = useCallback(async (silent = false) => {
    const currentRole = getStoredUser<SessionUser>()?.role;
    setRole(currentRole);
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const canViewBusinessReports = currentRole === 'MANAGER' || currentRole === 'ADMIN';
      const [metricData, orderData, revenueData, serviceData, branchData] = await Promise.all([
        api<DashboardMetrics>('/reports/dashboard'),
        currentRole === 'ADMIN'
          ? Promise.resolve({
              items: [],
              meta: { page: 1, limit: 10, total: 0, pages: 0 },
            } as PageType<OrderSummary>)
          : api<PageType<OrderSummary>>('/orders?limit=10').catch(() => ({
              items: [],
              meta: { page: 1, limit: 10, total: 0, pages: 0 },
            })),
        canViewBusinessReports
          ? api<RevenueData>('/reports/revenue').catch(() => ({ byDay: {}, total: 0, count: 0 }))
          : Promise.resolve({ byDay: {}, total: 0, count: 0 }),
        canViewBusinessReports
          ? api<ServiceDatum[]>('/reports/services').catch(() => [])
          : Promise.resolve([]),
        currentRole === 'ADMIN'
          ? api<BranchOverview>('/reports/branches').catch(() => null)
          : Promise.resolve(null),
      ]);
      setMetrics(metricData);
      setOrders(orderData.items);
      setRevenue(revenueData);
      setServices(serviceData);
      setBranchOverview(branchData);
    } catch (error) {
      const message = error instanceof Error ? error.message : t('Unable to load dashboard');
      setError(message);
      if (!silent) notify(message, true);
    } finally {
      setLoading(false);
    }
  }, [notify, t]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(true), 15000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useLiveRefresh(() => refresh(true));
  useBranchRefresh(() => {
    void refresh(true);
  });

  const activeOrders = metrics
    ? Object.entries(metrics.orderCounts)
        .filter(([status]) => !['DELIVERED', 'CANCELLED', 'REJECTED'].includes(status))
        .reduce((sum, [, count]) => sum + count, 0)
    : 0;
  const liveOrders = liveOrdersForRole(orders, role);
  const isOperator = role === 'OPERATOR';
  const isAdmin = role === 'ADMIN';
  const isManagerOrAdmin = role === 'MANAGER' || role === 'ADMIN';
  const copy = role ? roleOverviewCopy[role] : roleOverviewCopy.ADMIN;
  const pending = loading && !metrics;

  const operatorAssigned =
    (metrics?.washingCounts.PENDING ?? 0) + (metrics?.washingCounts.ASSIGNED ?? 0);
  const operatorInProgress = metrics?.washingCounts.WASHING_IN_PROGRESS ?? metrics?.washingCounts.IN_PROGRESS ?? 0;
  const operatorCompleted = metrics?.washingCounts.COMPLETED ?? 0;

  const liveOrdersCard = (
    <Card
      title={isOperator ? t('My active work') : t('Live orders')}
      subtitle={role ? t(roleLiveSubtitles[role]) : t('Active work across your workspace')}
      action={
        <button
          className="link-button"
          onClick={() => void runSyncFeedback(() => refresh(true))}
        >
          <RefreshCw size={14} /> {t('Refresh')}
        </button>
      }
      bodyClassName="live-order-body"
    >
      {pending ? (
        <SkeletonList rows={3} />
      ) : liveOrders.length === 0 ? (
        <Empty
          title={isOperator ? t('No active cleaning tasks') : t('Nothing needs attention')}
          message={
            isOperator
              ? t('Orders assigned to you will appear here when they are ready for cleaning.')
              : t('Live orders for your role will appear here.')
          }
        />
      ) : (
        <div className="live-order-list">
          {liveOrders.map((order) => (
            <button
              key={order.id}
              type="button"
              className="live-order-row"
              onClick={() => setDrawerId(order.id)}
            >
              <div className="live-order-main">
                <span className="live-order-code">{order.bookingCode}</span>
                <span className="live-order-meta">
                  {order.customer.user.firstName} {order.customer.user.lastName ?? ''} -{' '}
                  {t('{count} item(s)', { count: order._count.items })} - {dateTime(order.placedAt)}
                </span>
              </div>
              <StatusBadge status={order.status} />
              <span className="live-order-amount">{money(order.totalAmount, order.currency)}</span>
            </button>
          ))}
        </div>
      )}
    </Card>
  );

  const recentOrdersCard = (
    <Card
      title={t('Recent orders')}
      subtitle={isOperator ? t('Orders related to your work') : t('Latest activity across your workspace')}
      action={<Link className="link-button" href="/orders">{t('Open orders')}</Link>}
      bodyClassName="table-wrap"
    >
      {pending ? (
        <table>
          <thead>
            <tr>
              <th>{t('Booking')}</th>
              <th>{t('Customer')}</th>
              <th>{t('Status')}</th>
              <th className="cell-right">{t('Total')}</th>
              <th className="cell-right">{t('Placed')}</th>
            </tr>
          </thead>
          <SkeletonRows rows={6} columns={5} />
        </table>
      ) : orders.length === 0 ? (
        <Empty title={t('No orders yet')} message={t('Orders will appear here when available.')} />
      ) : (
        <table>
          <thead>
            <tr>
              <th>{t('Booking')}</th>
              <th>{t('Customer')}</th>
              <th>{t('Status')}</th>
              <th className="cell-right">{t('Total')}</th>
              <th className="cell-right">{t('Placed')}</th>
            </tr>
          </thead>
          <tbody>
            {orders.slice(0, 6).map((order) => (
              <tr key={order.id} onClick={() => setDrawerId(order.id)} style={{ cursor: 'pointer' }}>
                <td className="cell-strong">{order.bookingCode}</td>
                <td>
                  <div className="cell-strong">{order.customer.user.firstName} {order.customer.user.lastName ?? ''}</div>
                  <div className="cell-muted">{t('{count} item(s)', { count: order._count.items })}</div>
                </td>
                <td><StatusBadge status={order.status} /></td>
                <td className="cell-right cell-strong">{money(order.totalAmount, order.currency)}</td>
                <td className="cell-right cell-muted">{dateTime(order.placedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );

  const insightCards = (
    <>
      <Card title={t('Service demand')} subtitle={t('Most requested services')}>
        {pending ? (
          <div style={{ display: 'grid', gap: 16 }}>
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                  <Skeleton width="45%" height={12} />
                  <Skeleton width={60} height={10} />
                </div>
                <div style={{ marginTop: 8 }}><Skeleton width="100%" height={8} radius={999} /></div>
              </div>
            ))}
          </div>
        ) : services.length === 0 ? (
          <Empty title={t('No service data')} message={t('Service demand appears after the first orders.')} />
        ) : (
          services.slice(0, 5).map((service) => (
            <div className="progress-row" key={service.name}>
              <div className="progress-meta">
                <strong>{service.name}</strong>
                <span className="cell-muted">{t('{count} orders', { count: service.orders })}</span>
              </div>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{ width: `${(service.orders / Math.max(services[0].orders, 1)) * 100}%` }}
                />
              </div>
            </div>
          ))
        )}
      </Card>

      <Card title={t('Cleaning throughput')} subtitle={t('Bench activity snapshot')}>
        {pending ? (
          <SkeletonBars bars={5} height={150} />
        ) : (
          <>
            <MiniBars
              values={[
                metrics?.washingCounts.PENDING ?? 0,
                metrics?.washingCounts.ASSIGNED ?? 0,
                metrics?.washingCounts.IN_PROGRESS ?? 0,
                metrics?.washingCounts.COMPLETED ?? 0,
                metrics?.orderCounts.READY_FOR_DELIVERY ?? 0,
              ]}
            />
            <div className="cell-muted" style={{ marginTop: 10, fontSize: 11 }}>
              {t('Pending - Assigned - In progress - Completed - Ready')}
            </div>
          </>
        )}
      </Card>

      <Card title={t('Team rhythm')} subtitle={t('What needs attention now')}>
        {pending ? (
          <div style={{ display: 'grid', gap: 14 }}>
            {Array.from({ length: isManagerOrAdmin ? 3 : 2 }).map((_, index) => (
              <div key={index} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Skeleton width={40} height={40} radius={12} />
                <div style={{ flex: 1 }}>
                  <Skeleton width="55%" height={13} />
                  <div style={{ marginTop: 8 }}><Skeleton width="70%" height={10} /></div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <span className="stat-icon teal"><CircleCheck size={19} /></span>
              <div>
                <strong>{t('{count} orders ready', { count: metrics?.orderCounts.READY_FOR_DELIVERY ?? 0 })}</strong>
                <div className="cell-muted">{t('Waiting for return dispatch')}</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <span className="stat-icon amber"><Clock3 size={19} /></span>
              <div>
                <strong>{t('{count} aging tasks', { count: metrics?.overdueTasks ?? 0 })}</strong>
                <div className="cell-muted">{t('Review the cleaning queue')}</div>
              </div>
            </div>
            {isManagerOrAdmin ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span className="stat-icon rose"><Truck size={19} /></span>
                <div>
                  <strong>{t('{count} failed deliveries', { count: metrics?.failedDeliveries ?? 0 })}</strong>
                  <div className="cell-muted">{t('Needs follow-up with customers')}</div>
                </div>
              </div>
            ) : null}
          </>
        )}
      </Card>
    </>
  );

  if (!loading && !metrics) {
    return (
      <div className="page-header">
        <div>
          <div className="eyebrow">{t(copy.eyebrow)}</div>
          <h1 className="title">{t('Overview unavailable')}</h1>
          <p className="subtitle">{error ?? t('Unable to load dashboard data.')}</p>
          <button className="btn btn-primary" onClick={() => void refresh()}>{t('Try again')}</button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="page-header">
        <div>
          <div className="eyebrow">{t(copy.eyebrow)}</div>
          <h1 className="title">{t(copy.title)}</h1>
          <p className="subtitle">{t(copy.subtitle)}</p>
        </div>
        <div className="header-actions">
          {isOperator ? (
            <Link className="btn btn-primary" href="/washing">
              {t('Open cleaning queue')} <ArrowUpRight size={16} />
            </Link>
          ) : isAdmin ? (
            <Link className="btn btn-primary" href="/reports">
              {t('Reports')} <ArrowUpRight size={16} />
            </Link>
          ) : isManagerOrAdmin ? (
            <>
              <Link className="btn btn-secondary" href="/orders">{t('View all orders')}</Link>
              <Link className="btn btn-primary" href="/reports">
                {t('Reports')} <ArrowUpRight size={16} />
              </Link>
            </>
          ) : (
            <Link className="btn btn-primary" href="/orders">
              {t('View all orders')} <ArrowUpRight size={16} />
            </Link>
          )}
        </div>
      </div>

      {isAdmin && branchOverview ? (
        <section className="branch-monitor">
          <div className="branch-monitor-head">
            <div>
              <div className="eyebrow">{t('Network monitor')}</div>
              <h2 className="branch-monitor-title">
                {selectedBranchId ? t('Focused branch performance') : t('All branches at a glance')}
              </h2>
              <p className="subtitle">
                {selectedBranchId
                  ? t('Every page is now scoped to this branch. Switch back to all branches to compare the full network.')
                  : t('Monitor orders, revenue, cleaning and deliveries across every cleaning center.')}
              </p>
            </div>
            <div className="branch-monitor-actions">
              <span className="badge green">
                {t('{active} active of {total}', {
                  active: branchOverview.totals.activeBranches,
                  total: branchOverview.totals.branches,
                })}
              </span>
              {selectedBranchId ? (
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => setSelectedBranchId(null)}
                >
                  <Building2 size={14} /> {t('All branches')}
                </button>
              ) : null}
            </div>
          </div>

          <div className="branch-card-grid">
            {branchOverview.branches.map((branch) => {
              const isSelected = branch.id === selectedBranchId;
              return (
                <button
                  key={branch.id}
                  type="button"
                  className={`branch-card${isSelected ? ' selected' : ''}`}
                  onClick={() => setSelectedBranchId(branch.id)}
                  title={t('Switch to {name}', { name: branch.name })}
                >
                  <div className="branch-card-top">
                    <div>
                      <div className="branch-card-name">
                        <Building2 size={15} /> {branch.name}
                      </div>
                      <div className="branch-card-code">
                        {branch.code} · {branch.city}
                      </div>
                    </div>
                    <StatusBadge status={branch.status} />
                  </div>
                  <div className="branch-card-metrics">
                    <div>
                      <span>{t('Active orders')}</span>
                      <strong>{branch.activeOrders}</strong>
                    </div>
                    <div>
                      <span>{t('Today')}</span>
                      <strong>{branch.todayOrders}</strong>
                    </div>
                    <div>
                      <span>{t('Revenue')}</span>
                      <strong>{money(branch.collectedRevenue)}</strong>
                    </div>
                    <div>
                      <span>{t('Cleaning')}</span>
                      <strong>{branch.washingInProgress}</strong>
                    </div>
                    <div>
                      <span>{t('Deliveries')}</span>
                      <strong>{branch.activePickups + branch.activeReturns}</strong>
                    </div>
                    <div>
                      <span>{t('Overdue')}</span>
                      <strong className={branch.overdueTasks > 0 ? 'branch-alert' : undefined}>
                        {branch.overdueTasks}
                      </strong>
                    </div>
                  </div>
                  <div className="branch-card-foot">
                    <span>
                      {t('{employees} team · {orders} orders', {
                        employees: branch.employees,
                        orders: branch.orders,
                      })}
                    </span>
                    <span className={isSelected ? 'branch-selected-label' : undefined}>
                      {isSelected ? t('Viewing branch') : t('Switch branch')}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {isOperator || isAdmin ? null : liveOrdersCard}

      <div className="stat-grid">
        {isOperator ? (
          <>
            <StatCard
              label={t('Waiting for me')}
              value={operatorAssigned}
              hint={t('Pending or assigned to you')}
              icon={<Package size={20} />}
              loading={pending}
            />
            <StatCard
              label={t('In progress')}
              value={operatorInProgress}
              hint={t('Currently on your bench')}
              icon={<Droplets size={20} />}
              tone="teal"
              loading={pending}
            />
            <StatCard
              label={t('Completed')}
              value={operatorCompleted}
              hint={t('Cleaning tasks finished')}
              icon={<CircleCheck size={20} />}
              tone="amber"
              loading={pending}
            />
            <StatCard
              label={t('Aging tasks')}
              value={metrics?.overdueTasks ?? 0}
              hint={t('Older than 48 hours')}
              icon={<Clock3 size={20} />}
              tone="rose"
              loading={pending}
            />
          </>
        ) : (
          <>
            <StatCard
              label={t('Active orders')}
              value={activeOrders}
              hint={t('{count} placed today', { count: metrics?.todayOrders ?? 0 })}
              icon={<Package size={20} />}
              loading={pending}
            />
            <StatCard
              label={t('Collected revenue')}
              value={money(metrics?.collectedRevenue ?? 0)}
              hint={t('{count} completed payments', { count: metrics?.completedPayments ?? 0 })}
              icon={<Banknote size={20} />}
              tone="teal"
              loading={pending}
            />
            <StatCard
              label={t('Cleaning in progress')}
              value={metrics?.washingCounts.WASHING_IN_PROGRESS ?? metrics?.washingCounts.IN_PROGRESS ?? 0}
              hint={t('{count} tasks older than 48h', { count: metrics?.overdueTasks ?? 0 })}
              icon={<Droplets size={20} />}
              tone="amber"
              loading={pending}
            />
            <StatCard
              label={t('Pickups in motion')}
              value={(metrics?.activePickups ?? 0) + (metrics?.activeReturns ?? 0)}
              hint={t('{count} failed deliveries', { count: metrics?.failedDeliveries ?? 0 })}
              icon={<Truck size={20} />}
              tone="rose"
              loading={pending}
            />
          </>
        )}
      </div>

      {isOperator ? liveOrdersCard : null}

      {isOperator ? (
        <div className="grid two" style={{ marginBottom: 18 }}>
          <Card title={t('My cleaning throughput')} subtitle={t('Your task status snapshot')}>
            {pending ? (
              <SkeletonBars bars={5} height={150} />
            ) : (
              <>
                <MiniBars
                  values={[
                    metrics?.washingCounts.PENDING ?? 0,
                    metrics?.washingCounts.ASSIGNED ?? 0,
                    operatorInProgress,
                    operatorCompleted,
                    metrics?.orderCounts.READY_FOR_DELIVERY ?? 0,
                  ]}
                />
                <div className="cell-muted" style={{ marginTop: 10, fontSize: 11 }}>
                  {t('Pending - Assigned - In progress - Completed - Ready for delivery')}
                </div>
              </>
            )}
          </Card>
          <Card title={t('What needs attention')} subtitle={t('Keep the bench moving')}>
            {pending ? (
              <div style={{ display: 'grid', gap: 14 }}>
                {Array.from({ length: 3 }).map((_, index) => (
                  <div key={index} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <Skeleton width={40} height={40} radius={12} />
                    <div style={{ flex: 1 }}>
                      <Skeleton width="55%" height={13} />
                      <div style={{ marginTop: 8 }}><Skeleton width="75%" height={10} /></div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                  <span className="stat-icon teal"><Droplets size={19} /></span>
                  <div>
                    <strong>{t('{count} item(s) in progress', { count: operatorInProgress })}</strong>
                    <div className="cell-muted">{t('Finish and mark items completed when done')}</div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                  <span className="stat-icon amber"><Clock3 size={19} /></span>
                  <div>
                    <strong>{t('{count} aging task(s)', { count: metrics?.overdueTasks ?? 0 })}</strong>
                    <div className="cell-muted">{t('Tasks older than 48 hours need review')}</div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span className="stat-icon"><CircleCheck size={19} /></span>
                  <div>
                    <strong>{t('{count} completed', { count: operatorCompleted })}</strong>
                    <div className="cell-muted">{t('Good progress on your assigned work')}</div>
                  </div>
                </div>
              </>
            )}
          </Card>
        </div>
      ) : (
        <div className="grid two" style={{ marginBottom: 18 }}>
          <Card
            title={t('Revenue trend')}
            subtitle={t('Completed payments by day')}
            action={pending ? <Skeleton width={90} height={22} radius={999} /> : <span className="badge green">{t('{amount} total', { amount: money(revenue.total) })}</span>}
          >
            {pending ? <SkeletonBars height={200} /> : <RevenueChart byDay={revenue.byDay} />}
          </Card>
          <Card title={t('Order mix')} subtitle={t('Current order status distribution')}>
            {pending ? <SkeletonBars height={200} /> : <StatusDonut counts={metrics?.orderCounts ?? {}} />}
          </Card>
        </div>
      )}

      <div className={isAdmin ? 'grid three' : 'grid two'}>
        {isAdmin ? null : recentOrdersCard}

        {isOperator ? (
          <Card title={t('Quick actions')} subtitle={t('Jump to the work that matters')}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <span className="stat-icon teal"><Sparkles size={19} /></span>
              <div>
                <Link className="link-button" href="/washing">{t('Open cleaning queue')}</Link>
                <div className="cell-muted">{t('Update item status as you work')}</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <span className="stat-icon"><Package size={19} /></span>
              <div>
                <Link className="link-button" href="/orders">{t('View orders')}</Link>
                <div className="cell-muted">{t('Check order details and item notes')}</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span className="stat-icon amber"><Clock3 size={19} /></span>
              <div>
                <Link className="link-button" href="/history">{t('View history')}</Link>
                <div className="cell-muted">{t('See completed work')}</div>
              </div>
            </div>
          </Card>
        ) : isAdmin ? (
          insightCards
        ) : (
          <div className="grid" style={{ alignContent: 'start' }}>
            {insightCards}
          </div>
        )}
      </div>

      <OrderDrawer
        orderId={drawerId}
        onClose={() => setDrawerId(null)}
        onChanged={() => void refresh(true)}
        notify={notify}
      />
      {toast ? <Toast {...toast} /> : null}
    </>
  );
}
