'use client';

import { CheckCircle2, RotateCcw, Search, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { RevenueChart } from '@/components/Charts';
import { OrderDrawer } from '@/components/OrderDrawer';
import { Card, Empty, money, Skeleton, SkeletonBars, SkeletonRows, StatusBadge, Toast, dateTime } from '@/components/ui';
import { api, post } from '@/lib/api';
import { useBranchRefresh } from '@/lib/branch';
import { useLiveRefresh } from '@/lib/realtime';
import type { PaymentRecord } from '@/lib/types';

export default function PaymentsPage() {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [revenue, setRevenue] = useState<{ byDay: Record<string, number>; total: number; count: number }>({ byDay: {}, total: 0, count: 0 });
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [pendingIds, setPendingIds] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);

  const notify = useCallback((message: string, error?: boolean) => {
    setToast({ message, error });
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  const refresh = useCallback(
    async (initial = false) => {
      if (initial) setLoading(true);
      try {
        const [paymentData, revenueData] = await Promise.all([
          api<PaymentRecord[]>('/payments'),
          api<{ byDay: Record<string, number>; total: number; count: number }>('/reports/revenue'),
        ]);
        setPayments(paymentData);
        setRevenue(revenueData);
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Unable to load payments', true);
      } finally {
        if (initial) setLoading(false);
      }
    },
    [notify],
  );

  useEffect(() => {
    void refresh(true);
  }, [refresh]);

  useLiveRefresh(() => refresh());
  useBranchRefresh(() => {
    void refresh(true);
  });

  function markPending(id: string, value: boolean) {
    setPendingIds((current) => {
      const next = { ...current };
      if (value) next[id] = true;
      else delete next[id];
      return next;
    });
  }

  async function act(id: string, message: string, action: () => Promise<unknown>, status?: string) {
    if (pendingIds[id]) return;
    markPending(id, true);
    try {
      await action();
      if (status) {
        setPayments((current) =>
          current.map((payment) => (payment.id === id ? { ...payment, status } : payment)),
        );
      }
      notify(message);
      await refresh();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Action failed', true);
    } finally {
      markPending(id, false);
    }
  }

  async function verify(id: string) {
    await act(
      id,
      'Payment verified',
      () => post(`/payments/${id}/verify`, { status: 'COMPLETED' }),
      'COMPLETED',
    );
  }

  async function reject(id: string) {
    const reason = window.prompt('Reason for rejecting this payment');
    if (!reason || reason.trim().length < 3) {
      notify('Enter a rejection reason of at least 3 characters', true);
      return;
    }
    await act(
      id,
      'Payment rejected',
      () => post(`/payments/${id}/verify`, { status: 'FAILED', notes: reason.trim() }),
      'FAILED',
    );
  }

  async function refund(id: string) {
    const reason = window.prompt('Reason for refund');
    if (!reason) return;
    await act(id, 'Payment refunded', () => post(`/payments/${id}/refund`, { reason }));
  }

  async function viewReceipt(assetId: string) {
    try {
      const result = await api<{ url: string }>(`/uploads/${assetId}/url`);
      window.open(result.url, '_blank', 'noopener,noreferrer');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to open receipt', true);
    }
  }

  const completed = payments.filter((payment) => payment.status === 'COMPLETED').length;
  const pending = payments.filter((payment) => payment.status === 'PENDING').length;

  const term = search.trim().toLowerCase();
  const filteredPayments = term
    ? payments.filter((payment) => {
        const customer = `${payment.order.customer.user.firstName} ${payment.order.customer.user.lastName ?? ''}`;
        return [
          payment.order.bookingCode,
          customer,
          payment.method,
          payment.method.replaceAll('_', ' '),
          payment.kind,
          payment.status,
          payment.transactionReference ?? '',
          payment.notes ?? '',
          payment.currency,
          String(payment.amount),
        ]
          .join(' ')
          .toLowerCase()
          .includes(term);
      })
    : payments;

  return (
    <>
      <div className="page-header">
        <div>
          <div className="eyebrow">Finance</div>
          <h1 className="title">Payments</h1>
          <p className="subtitle">Verify collections, handle refunds and monitor revenue.</p>
        </div>
      </div>

      <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        <Card title="Collected" subtitle="Completed payments">
          {loading && payments.length === 0 ? (
            <Skeleton width="70%" height={28} />
          ) : (
            <div className="stat-value" style={{ color: 'var(--green)' }}>{money(revenue.total)}</div>
          )}
        </Card>
        <Card title="Transactions" subtitle="Completed count">
          {loading && payments.length === 0 ? (
            <Skeleton width="40%" height={28} />
          ) : (
            <div className="stat-value">{revenue.count}</div>
          )}
        </Card>
        <Card title="Awaiting verification" subtitle="Pending records">
          {loading && payments.length === 0 ? (
            <Skeleton width="35%" height={28} />
          ) : (
            <div className="stat-value" style={{ color: 'var(--amber)' }}>{pending}</div>
          )}
        </Card>
      </div>

      <div style={{ marginBottom: 18 }}>
        <Card title="Revenue by day" subtitle="Completed collections">
          {loading && payments.length === 0 ? <SkeletonBars height={200} /> : <RevenueChart byDay={revenue.byDay} />}
        </Card>
      </div>

      <Card
        title="Payment ledger"
        subtitle={`${filteredPayments.length} of ${payments.length} records - ${completed} completed`}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, marginBottom: 14 }}>
          <div className="search" style={{ width: 320 }}>
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Booking code, customer or reference"
              aria-label="Search payments"
            />
          </div>
          {term ? (
            <span className="cell-muted">
              {filteredPayments.length} matching {filteredPayments.length === 1 ? 'payment' : 'payments'}
            </span>
          ) : null}
        </div>
        {loading && payments.length === 0 ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Method</th>
                  <th>Reference</th>
                  <th>Receipt</th>
                  <th>Status</th>
                  <th className="cell-right">Amount</th>
                  <th className="cell-right">Date</th>
                  <th className="cell-right">Action</th>
                </tr>
              </thead>
              <SkeletonRows rows={6} columns={9} />
            </table>
          </div>
        ) : payments.length === 0 ? (
          <Empty title="No payments recorded" message="Payment activity appears here." />
        ) : filteredPayments.length === 0 ? (
          <Empty title="No matching payments" message={`Nothing matches "${search.trim()}".`} />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Method</th>
                  <th>Reference</th>
                  <th>Receipt</th>
                  <th>Status</th>
                  <th className="cell-right">Amount</th>
                  <th className="cell-right">Date</th>
                  <th className="cell-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredPayments.map((payment) => (
                  <tr
                    key={payment.id}
                    onClick={() => setDrawerId(payment.orderId)}
                    style={{ cursor: 'pointer' }}
                  >
                    <td className="cell-strong">{payment.order.bookingCode}</td>
                    <td>{payment.order.customer.user.firstName} {payment.order.customer.user.lastName ?? ''}</td>
                    <td><StatusBadge status={payment.method} /></td>
                    <td className="cell-muted">
                      {payment.transactionReference ?? '-'}
                      {payment.notes ? (
                        <div style={{ fontSize: 11, marginTop: 3 }}>
                          {payment.status === 'FAILED' ? 'Reason: ' : ''}
                          {payment.notes}
                        </div>
                      ) : null}
                    </td>
                    <td>
                      {payment.receipt ? (
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={(event) => {
                            event.stopPropagation();
                            void viewReceipt(payment.receipt!.id);
                          }}
                        >
                          View receipt
                        </button>
                      ) : (
                        <span className="cell-muted">{payment.method === 'CASH' ? 'Cash' : 'Missing'}</span>
                      )}
                    </td>
                    <td><StatusBadge status={payment.status} /></td>
                    <td className="cell-right cell-strong">{money(payment.amount, payment.currency)}</td>
                    <td className="cell-right cell-muted">{dateTime(payment.paidAt ?? payment.createdAt)}</td>
                    <td className="cell-right">
                      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                        {payment.status === 'PENDING' ? (
                          <>
                            <button
                              className="btn btn-primary btn-sm"
                              disabled={Boolean(pendingIds[payment.id])}
                              onClick={(event) => {
                                event.stopPropagation();
                                void verify(payment.id);
                              }}
                            >
                              {pendingIds[payment.id] ? <span className="spinner spinner-sm" /> : <CheckCircle2 size={14} />}
                              Verify
                            </button>
                            <button
                              className="btn btn-danger btn-sm"
                              disabled={Boolean(pendingIds[payment.id])}
                              onClick={(event) => {
                                event.stopPropagation();
                                void reject(payment.id);
                              }}
                            >
                              {pendingIds[payment.id] ? <span className="spinner spinner-sm" /> : <XCircle size={14} />}
                              Reject
                            </button>
                          </>
                        ) : null}
                        {payment.status === 'COMPLETED' ? (
                          <button
                            className="btn btn-danger btn-sm"
                            disabled={Boolean(pendingIds[payment.id])}
                            onClick={(event) => {
                              event.stopPropagation();
                              void refund(payment.id);
                            }}
                          >
                            {pendingIds[payment.id] ? <span className="spinner spinner-sm" /> : <RotateCcw size={14} />}
                            Refund
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
