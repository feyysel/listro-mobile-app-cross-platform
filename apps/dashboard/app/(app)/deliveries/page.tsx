'use client';

import { CheckCircle2, MapPin, Play, Search, Truck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Card, Empty, SkeletonCard, StatusBadge, Toast, dateTime } from '@/components/ui';
import { api, asPage, patch, qs } from '@/lib/api';
import { useBranchRefresh } from '@/lib/branch';
import { useLiveRefresh } from '@/lib/realtime';
import { useStoredUser } from '@/lib/session';
import type { Delivery, Page, SessionUser } from '@/lib/types';

const tabs = ['ALL', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'FAILED'];

export default function DeliveriesPage() {
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, pages: 1 });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);
  const user = useStoredUser<SessionUser>();
  const isStaff = user?.role === 'MANAGER' || user?.role === 'ADMIN';

  const notify = useCallback((message: string, error?: boolean) => {
    setToast({ message, error });
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  const refresh = useCallback(
    async (initial = false) => {
      if (!user?.role) return;
      if (initial) setLoading(true);
      try {
        const path = isStaff ? '/deliveries' : '/deliveries/my';
        const query = qs({ page, limit: 10, status: status === 'ALL' ? undefined : status });
        const res = await api<Page<Delivery> | Delivery[]>(`${path}${query}`);
        const next = asPage<Delivery>(res, page, 10);
        setDeliveries(next.items);
        setMeta(next.meta);
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Unable to load deliveries', true);
      } finally {
        if (initial) setLoading(false);
      }
    },
    [isStaff, notify, user?.role, page, status],
  );

  useEffect(() => {
    void refresh(true);
  }, [refresh]);

  useLiveRefresh(() => refresh());
  useBranchRefresh(() => {
    setPage(1);
    void refresh(true);
  });

  function markPending(id: string, value: boolean) {
    setPending((current) => {
      const next = { ...current };
      if (value) next[id] = true;
      else delete next[id];
      return next;
    });
  }

  async function update(id: string, nextStatus: string, message: string, reason?: string) {
    if (pending[id]) return;
    markPending(id, true);
    try {
      await patch(`/deliveries/${id}/status`, {
        status: nextStatus,
        ...(reason ? { reason } : {}),
      });
      setDeliveries((current) =>
        current.map((delivery) =>
          delivery.id === id ? { ...delivery, status: nextStatus } : delivery,
        ),
      );
      notify(message);
      await refresh();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Update failed', true);
    } finally {
      markPending(id, false);
    }
  }

  function markFailed(delivery: Delivery) {
    const reason = window.prompt('Reason for failed delivery');
    if (!reason || reason.trim().length < 3) {
      if (reason !== null) notify('Enter a reason of at least 3 characters', true);
      return;
    }
    void update(delivery.id, 'FAILED', 'Delivery marked failed', reason.trim());
  }

  const query = search.trim().toLowerCase();
  const visible = deliveries
    .filter((delivery) => status === 'ALL' || delivery.status === status)
    .filter((delivery) => {
      if (!query) return true;
      const customer = `${delivery.order.customer.user.firstName} ${delivery.order.customer.user.lastName ?? ''}`.trim();
      const employee = delivery.employee
        ? `${delivery.employee.user.firstName} ${delivery.employee.user.lastName ?? ''}`.trim()
        : '';
      const address = String((delivery.address as Record<string, unknown> | null)?.addressLine ?? '');
      return [
        delivery.order.bookingCode,
        delivery.type,
        delivery.status,
        delivery.order.status,
        customer,
        employee,
        address,
      ]
        .join(' ')
        .toLowerCase()
        .includes(query);
    });

  return (
    <>
      <div className="page-header">
        <div>
          <div className="eyebrow">Last mile</div>
          <h1 className="title">Deliveries</h1>
          <p className="subtitle">
            {isStaff
              ? 'Pickup and return routes across your branch scope.'
              : 'Pickup and return routes assigned to you.'}
          </p>
        </div>
      </div>

      <div className="filters">
        <div className="tabs">
          {tabs.map((tab) => (
            <button key={tab} className={`tab${status === tab ? ' active' : ''}`} onClick={() => setStatus(tab)}>
              {tab === 'ALL' ? 'All routes' : tab.replaceAll('_', ' ')}
            </button>
          ))}
        </div>
        <div className="search" style={{ width: 300 }}>
          <Search size={16} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Booking, customer, partner or address"
            aria-label="Search delivery routes"
          />
        </div>
      </div>

      <div className="grid three">
        {loading ? (
          Array.from({ length: 3 }).map((_, index) => <SkeletonCard key={index} lines={4} />)
        ) : visible.length === 0 ? (
          <Card title="No routes" subtitle="Nothing matches this filter">
            <Empty
              title="Clear roads"
              message={query ? `No routes match "${search.trim()}".` : 'No deliveries to show.'}
            />
          </Card>
        ) : (
          visible.map((delivery) => {
            const customerName = `${delivery.order.customer.user.firstName} ${delivery.order.customer.user.lastName ?? ''}`.trim();
            return (
              <Card
                key={delivery.id}
                title={`${delivery.type === 'PICKUP' ? 'Pickup' : 'Return'} · ${delivery.order.bookingCode}`}
                subtitle={`Assigned to ${delivery.employee ? `${delivery.employee.user.firstName} ${delivery.employee.user.lastName ?? ''}` : 'unassigned'}`}
                action={<StatusBadge status={delivery.status} />}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <span className="stat-icon"><MapPin size={18} /></span>
                  <div>
                    <strong>{customerName}</strong>
                    <div className="cell-muted">{String((delivery.address as Record<string, unknown> | null)?.addressLine ?? 'Address on file')}</div>
                  </div>
                </div>
                <div className="detail-grid">
                  <div className="detail-box"><span>Order status</span><strong>{delivery.order.status.replaceAll('_', ' ')}</strong></div>
                  <div className="detail-box"><span>Scheduled</span><strong>{dateTime(delivery.scheduledAt)}</strong></div>
                </div>
                <div className="drawer-actions" style={{ marginTop: 16 }}>
                  {delivery.status === 'ASSIGNED' ? (
                    <button
                      className="btn btn-primary btn-sm"
                      disabled={Boolean(pending[delivery.id])}
                      onClick={() => void update(delivery.id, 'IN_PROGRESS', 'Route started')}
                    >
                      {pending[delivery.id] ? <span className="spinner spinner-sm" /> : <Play size={14} />}
                      Start route
                    </button>
                  ) : null}
                  {delivery.status === 'IN_PROGRESS' ? (
                    <button
                      className="btn btn-primary btn-sm"
                      disabled={Boolean(pending[delivery.id])}
                      onClick={() => void update(delivery.id, 'COMPLETED', 'Delivery completed')}
                    >
                      {pending[delivery.id] ? <span className="spinner spinner-sm" /> : <CheckCircle2 size={14} />}
                      Complete
                    </button>
                  ) : null}
                  {['ASSIGNED', 'IN_PROGRESS'].includes(delivery.status) ? (
                    <button
                      className="btn btn-danger btn-sm"
                      disabled={Boolean(pending[delivery.id])}
                      onClick={() => markFailed(delivery)}
                    >
                      {pending[delivery.id] ? <span className="spinner spinner-sm" /> : null}
                      Mark failed
                    </button>
                  ) : null}
                </div>
              </Card>
            );
          })
        )}
      </div>
      {toast ? <Toast {...toast} /> : null}
    </>
  );
}
