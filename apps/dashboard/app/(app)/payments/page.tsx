'use client';

import { CheckCircle2, ChevronLeft, ChevronRight, RotateCcw, Search, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { RevenueChart } from '@/components/Charts';
import { OrderDrawer } from '@/components/OrderDrawer';
import { Card, Empty, money, Skeleton, SkeletonBars, SkeletonRows, StatusBadge, Toast, dateTime } from '@/components/ui';
import { api, asPage, post, qs } from '@/lib/api';
import { enumLabel, useI18n } from '@/lib/i18n';
import { useBranchRefresh } from '@/lib/branch';
import { useLiveRefresh } from '@/lib/realtime';
import type { Page, PaymentRecord } from '@/lib/types';

const METHOD_OPTIONS = ['ALL', 'CASH', 'TELEBIRR', 'CBE_BIRR', 'BANK_TRANSFER', 'MANUAL'] as const;
const STATUS_OPTIONS = ['ALL', 'PENDING', 'COMPLETED', 'FAILED', 'REFUNDED'] as const;

export default function PaymentsPage() {
  const { lang, t } = useI18n();
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, pages: 1 });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<(typeof STATUS_OPTIONS)[number]>('ALL');
  const [method, setMethod] = useState<(typeof METHOD_OPTIONS)[number]>('ALL');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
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
        const query = qs({
          page,
          limit: 10,
          search: search.trim() || undefined,
          status: status === 'ALL' ? undefined : status,
          method: method === 'ALL' ? undefined : method,
          from: from ? new Date(from).toISOString() : undefined,
          to: to ? new Date(`${to}T23:59:59.999`).toISOString() : undefined,
        });
        const [paymentRes, revenueData] = await Promise.all([
          api<Page<PaymentRecord> | PaymentRecord[]>(`/payments${query}`),
          api<{ byDay: Record<string, number>; total: number; count: number }>('/reports/revenue'),
        ]);
        const pageData = asPage<PaymentRecord>(paymentRes, page, 10);
        setPayments(pageData.items);
        setMeta(pageData.meta);
        setRevenue(revenueData);
      } catch (error) {
        notify(error instanceof Error ? error.message : t('Unable to load payments'), true);
      } finally {
        if (initial) setLoading(false);
      }
    },
    [notify, t, page, search, status, method, from, to],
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
      notify(error instanceof Error ? error.message : t('Action failed'), true);
    } finally {
      markPending(id, false);
    }
  }

  async function verify(id: string) {
    if (!window.confirm(t('Verify this payment?'))) return;
    await act(
      id,
      t('Payment verified'),
      () => post(`/payments/${id}/verify`, { status: 'COMPLETED' }),
      'COMPLETED',
    );
  }

  async function reject(id: string) {
    const reason = window.prompt(t('Reason for rejecting this payment'));
    if (!reason || reason.trim().length < 3) {
      notify(t('Enter a rejection reason of at least 3 characters'), true);
      return;
    }
    if (!window.confirm(t('Reject this payment? This cannot be undone.'))) return;
    await act(
      id,
      t('Payment rejected'),
      () => post(`/payments/${id}/verify`, { status: 'FAILED', notes: reason.trim() }),
      'FAILED',
    );
  }

  async function refund(id: string) {
    const reason = window.prompt(t('Reason for refund'));
    if (!reason) return;
    if (!window.confirm(t('Refund this payment? This cannot be undone.'))) return;
    await act(id, t('Payment refunded'), () => post(`/payments/${id}/refund`, { reason }));
  }

  async function viewReceipt(assetId: string) {
    try {
      const result = await api<{ url: string }>(`/uploads/${assetId}/url`);
      window.open(result.url, '_blank', 'noopener,noreferrer');
    } catch (error) {
      notify(error instanceof Error ? error.message : t('Unable to open receipt'), true);
    }
  }

  const completed = payments.filter((p) => p.status === 'COMPLETED').length;
  const pending = payments.filter((p) => p.status === 'PENDING').length;

  return (
    <>
      <div className="page-header">
        <div>
          <div className="eyebrow">{t('Finance')}</div>
          <h1 className="title">{t('Payments')}</h1>
          <p className="subtitle">{t('Verify collections, handle refunds and monitor revenue.')}</p>
        </div>
      </div>

      <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        <Card title={t('Collected')} subtitle={t('Completed payments')}>
          {loading && payments.length === 0 ? <Skeleton width="70%" height={28} /> : <div className="stat-value" style={{ color: 'var(--green)' }}>{money(revenue.total)}</div>}
        </Card>
        <Card title={t('Transactions')} subtitle={t('Completed count')}>
          {loading && payments.length === 0 ? <Skeleton width="40%" height={28} /> : <div className="stat-value">{revenue.count}</div>}
        </Card>
        <Card title={t('Awaiting verification')} subtitle={t('Pending on this page')}>
          {loading && payments.length === 0 ? <Skeleton width="35%" height={28} /> : <div className="stat-value" style={{ color: 'var(--amber)' }}>{pending}</div>}
        </Card>
      </div>

      <div style={{ marginBottom: 18 }}>
        <Card title={t('Revenue by day')} subtitle={t('Completed collections')}>
          {loading && payments.length === 0 ? <SkeletonBars height={200} /> : <RevenueChart byDay={revenue.byDay} />}
        </Card>
      </div>

      <Card title={t('Payment ledger')} subtitle={t('{total} records • {completed} completed on this page', { total: meta.total, completed })}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: 12, marginBottom: 14 }}>
          <div className="search" style={{ width: 260 }}>
            <Search size={16} />
            <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder={t('Booking, customer or reference')} aria-label={t('Search payments')} />
          </div>
          <label className="field" style={{ minWidth: 150 }}><span>{t('Status')}</span><select value={status} onChange={(e) => { setStatus(e.target.value as typeof status); setPage(1); }}>{STATUS_OPTIONS.map((v) => <option key={v} value={v}>{v === 'ALL' ? t('All statuses') : enumLabel(v, lang)}</option>)}</select></label>
          <label className="field" style={{ minWidth: 170 }}><span>{t('Method')}</span><select value={method} onChange={(e) => { setMethod(e.target.value as typeof method); setPage(1); }}>{METHOD_OPTIONS.map((v) => <option key={v} value={v}>{v === 'ALL' ? t('All methods') : enumLabel(v, lang)}</option>)}</select></label>
          <label className="field" style={{ minWidth: 150 }}><span>{t('From')}</span><input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></label>
          <label className="field" style={{ minWidth: 150 }}><span>{t('To')}</span><input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></label>
          {(search || status !== 'ALL' || method !== 'ALL' || from || to) ? <button className="btn btn-secondary btn-sm" onClick={() => { setSearch(''); setStatus('ALL'); setMethod('ALL'); setFrom(''); setTo(''); setPage(1); }}>{t('Clear')}</button> : null}
        </div>
        {loading && payments.length === 0 ? (
          <div className="table-wrap"><table><thead><tr><th>{t('Order')}</th><th>{t('Customer')}</th><th>{t('Method')}</th><th>{t('Reference')}</th><th>{t('Receipt')}</th><th>{t('Status')}</th><th className="cell-right">{t('Amount')}</th><th className="cell-right">{t('Date')}</th><th className="cell-right">{t('Action')}</th></tr></thead><SkeletonRows rows={6} columns={9} /></table></div>
        ) : payments.length === 0 ? (
          <Empty title={t('No payments found')} message={t('Try different filters or date range.')} />
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead><tr><th>{t('Order')}</th><th>{t('Customer')}</th><th>{t('Method')}</th><th>{t('Reference')}</th><th>{t('Receipt')}</th><th>{t('Status')}</th><th className="cell-right">{t('Amount')}</th><th className="cell-right">{t('Date')}</th><th className="cell-right">{t('Action')}</th></tr></thead>
                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment.id} onClick={() => setDrawerId(payment.orderId)} style={{ cursor: 'pointer' }}>
                      <td className="cell-strong">{payment.order.bookingCode}</td>
                      <td>{payment.order.customer.user.firstName} {payment.order.customer.user.lastName ?? ''}</td>
                      <td><StatusBadge status={payment.method} /></td>
                      <td className="cell-muted">{payment.transactionReference ?? '-'}{payment.notes ? <div style={{ fontSize: 11, marginTop: 3 }}>{payment.status === 'FAILED' ? `${t('Reason:')} ` : ''}{payment.notes}</div> : null}</td>
                      <td>{payment.receipt ? <button className="btn btn-secondary btn-sm" onClick={(e) => { e.stopPropagation(); void viewReceipt(payment.receipt!.id); }}>{t('View receipt')}</button> : <span className="cell-muted">{payment.method === 'CASH' ? enumLabel('CASH', lang) : t('Missing')}</span>}</td>
                      <td><StatusBadge status={payment.status} /></td>
                      <td className="cell-right cell-strong">{money(payment.amount, payment.currency)}</td>
                      <td className="cell-right cell-muted">{dateTime(payment.paidAt ?? payment.createdAt)}</td>
                      <td className="cell-right"><div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                        {payment.status === 'PENDING' ? (<>
                          <button className="btn btn-primary btn-sm" disabled={Boolean(pendingIds[payment.id])} onClick={(e) => { e.stopPropagation(); void verify(payment.id); }}>{pendingIds[payment.id] ? <span className="spinner spinner-sm" /> : <CheckCircle2 size={14} />}{t('Verify')}</button>
                          <button className="btn btn-danger btn-sm" disabled={Boolean(pendingIds[payment.id])} onClick={(e) => { e.stopPropagation(); void reject(payment.id); }}>{pendingIds[payment.id] ? <span className="spinner spinner-sm" /> : <XCircle size={14} />}{t('Reject')}</button>
                        </>) : null}
                        {payment.status === 'COMPLETED' ? <button className="btn btn-danger btn-sm" disabled={Boolean(pendingIds[payment.id])} onClick={(e) => { e.stopPropagation(); void refund(payment.id); }}>{pendingIds[payment.id] ? <span className="spinner spinner-sm" /> : <RotateCcw size={14} />}{t('Refund')}</button> : null}
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 14, flexWrap: 'wrap' }}>
              <span className="cell-muted">{t('Page {page} of {pages} · {total} total', { page: meta.page, pages: Math.max(meta.pages, 1), total: meta.total })}</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-secondary btn-sm" disabled={page <= 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))}><ChevronLeft size={14} /> {t('Previous')}</button>
                <button className="btn btn-secondary btn-sm" disabled={page >= meta.pages || loading} onClick={() => setPage((p) => p + 1)}>{t('Next')} <ChevronRight size={14} /></button>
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
