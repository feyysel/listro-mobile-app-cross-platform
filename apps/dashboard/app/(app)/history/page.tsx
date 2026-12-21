'use client';

import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { OrderDrawer } from '@/components/OrderDrawer';
import { Card, dateTime, Empty, humanStatus, money, SkeletonRows, StatusBadge, Toast } from '@/components/ui';
import { api, getStoredUser } from '@/lib/api';
import { useBranchRefresh } from '@/lib/branch';
import { useI18n } from '@/lib/i18n';
import { useLiveRefresh } from '@/lib/realtime';
import type { OrderSummary, Page as PageType, SessionUser } from '@/lib/types';

const STATUS_OPTIONS = ['DELIVERED', 'CANCELLED', 'REJECTED', 'ALL'] as const;

export default function HistoryPage() {
  const { t } = useI18n();
  const [role] = useState(() => getStoredUser<SessionUser>()?.role);
  const canViewDetail = role === 'ADMIN' || role === 'MANAGER';
  const [data, setData] = useState<PageType<OrderSummary> | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<(typeof STATUS_OPTIONS)[number]>('DELIVERED');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const searchParam = params.get('search');
    if (searchParam) setSearch(searchParam);
  }, []);

  const notify = useCallback((message: string, error?: boolean) => {
    setToast({ message, error });
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({
      includePayments: 'true',
      historyOnly: 'true',
      page: String(page),
      limit: '10',
    });
    if (status !== 'ALL') params.set('status', status);
    if (search.trim()) params.set('search', search.trim());
    if (from) params.set('from', new Date(from).toISOString());
    if (to) params.set('to', new Date(`${to}T23:59:59.999`).toISOString());
    try {
      setData(await api<PageType<OrderSummary>>(`/orders?${params.toString()}`));
    } catch (error) {
      notify(error instanceof Error ? error.message : t('Unable to load history'), true);
    } finally {
      setLoading(false);
    }
  }, [page, search, status, from, to, notify, t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useLiveRefresh(refresh);
  useBranchRefresh(refresh);

  const paidAmount = (order: OrderSummary) =>
    (order.payments ?? [])
      .filter((payment) => payment.status === 'COMPLETED')
      .reduce((sum, payment) => sum + Number(payment.amount), 0);

  const deliveryPerson = (order: OrderSummary, type: 'PICKUP' | 'RETURN') => {
    const delivery = (order.deliveries ?? []).find((item) => item.type === type);
    const user = delivery?.employee?.user;
    if (!user) return t('Not assigned');
    return `${user.firstName} ${user.lastName ?? ''}`.trim();
  };

  return (
    <>
      <div className="page-header">
        <div>
          <div className="eyebrow">{t('Archive')}</div>
          <h1 className="title">{t('Order history')}</h1>
          <p className="subtitle">{t('Past orders with their payment records. Filter by date and status.')}</p>
        </div>
        <div className="header-actions">
          <span className="badge blue">{t('{count} history orders', { count: data?.meta.total ?? 0 })}</span>
        </div>
      </div>

      <div className="filters" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'end' }}>
        <div className="search" style={{ width: 280 }}>
          <Search size={16} />
          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder={t('Booking code or customer')}
          />
        </div>
        <label className="field" style={{ minWidth: 160 }}>
          <span>{t('Status')}</span>
          <select value={status} onChange={(event) => { setStatus(event.target.value as typeof status); setPage(1); }}>
            {STATUS_OPTIONS.map((value) => (
              <option key={value} value={value}>
                {value === 'ALL' ? t('All history statuses') : humanStatus(value)}
              </option>
            ))}
          </select>
        </label>
        <label className="field" style={{ minWidth: 150 }}>
          <span>{t('From')}</span>
          <input type="date" value={from} onChange={(event) => { setFrom(event.target.value); setPage(1); }} />
        </label>
        <label className="field" style={{ minWidth: 150 }}>
          <span>{t('To')}</span>
          <input type="date" value={to} onChange={(event) => { setTo(event.target.value); setPage(1); }} />
        </label>
        {(search || status !== 'DELIVERED' || from || to) ? (
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setSearch('');
              setStatus('DELIVERED');
              setFrom('');
              setTo('');
              setPage(1);
            }}
          >
            {t('Clear')}
          </button>
        ) : null}
      </div>

      <Card title={t('Order history')} subtitle={canViewDetail ? t('Click a row to view the full order and payment history') : t('History of work assigned to you')} bodyClassName="table-wrap">
        {loading && !data ? (
          <table>
            <thead>
              <tr>
                <th>{t('Booking')}</th>
                <th>{t('Customer')}</th>
                <th>{t('Items')}</th>
                <th>{t('Status')}</th>
                <th>{t('Picked up by')}</th>
                <th>{t('Returned by')}</th>
                <th>{t('Payments')}</th>
                <th className="cell-right">{t('Paid')}</th>
                <th className="cell-right">{t('Delivered')}</th>
              </tr>
            </thead>
            <SkeletonRows rows={6} columns={9} />
          </table>
        ) : !data || data.items.length === 0 ? (
          <Empty title={t('No completed orders')} message={t('Delivered orders will appear here with their payments.')} />
        ) : (
          <>
            <table>
              <thead>
                <tr>
                  <th>{t('Booking')}</th>
                  <th>{t('Customer')}</th>
                  <th>{t('Items')}</th>
                  <th>{t('Status')}</th>
                  <th>{t('Payments')}</th>
                  <th className="cell-right">{t('Paid')}</th>
                  <th className="cell-right">{t('Delivered')}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((order) => {
                  const completed = (order.payments ?? []).filter((payment) => payment.status === 'COMPLETED');
                  return (
                    <tr key={order.id} onClick={() => { if (canViewDetail) setDrawerId(order.id); }} style={{ cursor: canViewDetail ? 'pointer' : 'default' }}>
                      <td className="cell-strong">{order.bookingCode}</td>
                      <td>
                        <div className="cell-strong">{order.customer.user.firstName} {order.customer.user.lastName ?? ''}</div>
                        <div className="cell-muted">{order.customer.user.email}</div>
                      </td>
                      <td>{order._count.items}</td>
                      <td><StatusBadge status={order.status} /></td>
                      <td className="cell-muted">{deliveryPerson(order, 'PICKUP')}</td>
                      <td className="cell-muted">{deliveryPerson(order, 'RETURN')}</td>
                      <td className="cell-muted">
                        {t('{cleared}/{total} cleared', { cleared: completed.length, total: order.payments?.length ?? 0 })}
                      </td>
                      <td className="cell-right cell-strong">{money(paidAmount(order), order.currency)}</td>
                      <td className="cell-right cell-muted">{dateTime(order.completedAt ?? order.placedAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 18px', borderTop: '1px solid var(--line)' }}>
              <span className="cell-muted">
                {t('Page {page} of {pages} · {total} orders', { page: data.meta.page, pages: Math.max(data.meta.pages, 1), total: data.meta.total })}
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-secondary btn-sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
                  <ChevronLeft size={15} /> {t('Previous')}
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={page >= data.meta.pages}
                  onClick={() => setPage((value) => value + 1)}
                >
                  {t('Next')} <ChevronRight size={15} />
                </button>
              </div>
            </div>
          </>
        )}
      </Card>

      {canViewDetail ? (
        <OrderDrawer
          orderId={drawerId}
          onClose={() => setDrawerId(null)}
          onChanged={() => void refresh()}
          notify={notify}
        />
      ) : null}
      {toast ? <Toast {...toast} /> : null}
    </>
  );
}
