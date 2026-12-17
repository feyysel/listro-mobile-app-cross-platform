'use client';

import { Boxes, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { OrderDrawer } from '@/components/OrderDrawer';
import { Card, dateTime, Empty, money, SkeletonRows, StatusBadge, Toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useBranchRefresh } from '@/lib/branch';
import { useI18n } from '@/lib/i18n';
import { useLiveRefresh } from '@/lib/realtime';
import type { OrderSummary, Page as PageType } from '@/lib/types';

const statusTabs = [
  ['ALL', 'All'],
  ['PLACED', 'Placed'],
  ['CONFIRMED', 'Confirmed'],
  ['DELIVERY_ASSIGNED', 'Assigned'],
  ['PICKUP_IN_PROGRESS', 'Pickup'],
  ['RECEIVED_AT_CENTER', 'Received'],
  ['WASHING_IN_PROGRESS', 'Washing'],
  ['WASHING_COMPLETED', 'Wash done'],
  ['READY_FOR_DELIVERY', 'Ready'],
  ['OUT_FOR_DELIVERY', 'Out'],
];

export default function OrdersPage() {
  const { t } = useI18n();
  const [data, setData] = useState<PageType<OrderSummary> | null>(null);
  const [status, setStatus] = useState('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const searchParam = params.get('search');
    if (searchParam) setSearch(searchParam);
    const orderParam = params.get('order');
    if (orderParam) setDrawerId(orderParam);
  }, []);

  const notify = useCallback((message: string, error?: boolean) => {
    setToast({ message, error });
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), limit: '10', liveOnly: 'true' });
    if (status !== 'ALL') params.set('status', status);
    if (search) params.set('search', search);
    try {
      setData(await api<PageType<OrderSummary>>(`/orders?${params.toString()}`));
    } catch (error) {
      notify(error instanceof Error ? error.message : t('Unable to load orders'), true);
    } finally {
      setLoading(false);
    }
  }, [page, search, status, notify, t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useLiveRefresh(refresh);
  useBranchRefresh(refresh);

  return (
    <>
      <div className="page-header">
        <div>
          <div className="eyebrow">{t('Order control center')}</div>
          <h1 className="title">{t('Orders')}</h1>
          <p className="subtitle">{t('Live orders only. Completed orders are in History.')}</p>
        </div>
        <div className="header-actions">
          <span className="badge blue">{t('{count} total orders', { count: data?.meta.total ?? 0 })}</span>
        </div>
      </div>

      <div className="filters">
        <div className="tabs">
          {statusTabs.map(([value, label]) => (
            <button
              key={value}
              className={`tab${status === value ? ' active' : ''}`}
              onClick={() => {
                setStatus(value);
                setPage(1);
              }}
            >
              {t(label)}
            </button>
          ))}
        </div>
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
      </div>

      <Card title={t('Order queue')} subtitle={t('Click a row to inspect and act')} bodyClassName="table-wrap">
        {loading && !data ? (
          <table>
            <thead>
              <tr>
                <th>{t('Booking')}</th>
                <th>{t('Customer')}</th>
                <th>{t('Branch')}</th>
                <th>{t('Items')}</th>
                <th>{t('Status')}</th>
                <th className="cell-right">{t('Total')}</th>
                <th className="cell-right">{t('Placed')}</th>
              </tr>
            </thead>
            <SkeletonRows rows={8} columns={7} />
          </table>
        ) : !data || data.items.length === 0 ? (
          <Empty title={t('No matching orders')} message={t('Try a different status or search term.')} />
        ) : (
          <>
            <table>
              <thead>
                <tr>
                  <th>{t('Booking')}</th>
                  <th>{t('Customer')}</th>
                  <th>{t('Branch')}</th>
                  <th>{t('Items')}</th>
                  <th>{t('Status')}</th>
                  <th className="cell-right">{t('Total')}</th>
                  <th className="cell-right">{t('Placed')}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((order) => (
                  <tr key={order.id} onClick={() => setDrawerId(order.id)} style={{ cursor: 'pointer' }}>
                    <td className="cell-strong">{order.bookingCode}</td>
                    <td>
                      <div className="cell-strong">{order.customer.user.firstName} {order.customer.user.lastName ?? ''}</div>
                      <div className="cell-muted">{order.customer.user.email}</div>
                    </td>
                    <td className="cell-muted">{order.branch?.code ?? '—'}</td>
                    <td>{order._count.items}</td>
                    <td><StatusBadge status={order.status} /></td>
                    <td className="cell-right cell-strong">{money(order.totalAmount, order.currency)}</td>
                    <td className="cell-right cell-muted">{dateTime(order.placedAt)}</td>
                  </tr>
                ))}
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

      <OrderDrawer
        orderId={drawerId}
        onClose={() => setDrawerId(null)}
        onChanged={() => void refresh()}
        notify={notify}
      />
      {toast ? <Toast {...toast} /> : null}
    </>
  );
}
