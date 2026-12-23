'use client';

import { Pencil, Plus, Search, Trash2, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Card, Empty, Skeleton, SkeletonRows, Toast, humanStatus, money } from '@/components/ui';
import { api, asPage, patch, post, qs } from '@/lib/api';
import { useBranchRefresh } from '@/lib/branch';
import { useI18n } from '@/lib/i18n';
import { useLiveRefresh } from '@/lib/realtime';
import { useStoredUser } from '@/lib/session';
import type { Expense, ExpenseSummary, Page, SessionUser } from '@/lib/types';

const categories = ['RENT', 'SUPPLIES', 'SALARY', 'UTILITIES', 'MAINTENANCE', 'TRANSPORT', 'MARKETING', 'OTHER'];
const methods = ['CASH', 'TELEBIRR', 'BANK_TRANSFER', 'CARD', 'MOBILE_MONEY', 'OTHER'];

type FormState = {
  title: string;
  category: string;
  amount: string;
  expenseDate: string;
  method: string;
  reference: string;
  notes: string;
};

const emptyForm = (): FormState => ({
  title: '',
  category: 'OTHER',
  amount: '',
  expenseDate: new Date().toISOString().slice(0, 10),
  method: 'CASH',
  reference: '',
  notes: '',
});

function toIsoDate(date: string, end = false) {
  if (!date) return undefined;
  return new Date(`${date}T${end ? '23:59:59.999' : '00:00:00.000'}`).toISOString();
}

export default function ExpensesPage() {
  const { t } = useI18n();
  const user = useStoredUser<SessionUser>();
  const canManage = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  const [data, setData] = useState<(Page<Expense> & { meta: Page<Expense>['meta'] & { totalAmount?: number } }) | null>(null);
  const [summary, setSummary] = useState<ExpenseSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [method, setMethod] = useState('ALL');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [editing, setEditing] = useState<Expense | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Expense | null>(null);
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);

  const notify = useCallback((message: string, error?: boolean) => {
    setToast({ message, error });
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const query = qs({
        page,
        limit: 10,
        search: search || undefined,
        category: category === 'ALL' ? undefined : category,
        method: method === 'ALL' ? undefined : method,
        from: toIsoDate(from),
        to: toIsoDate(to, true),
      });
      const summaryQuery = qs({
        search: search || undefined,
        category: category === 'ALL' ? undefined : category,
        method: method === 'ALL' ? undefined : method,
        from: toIsoDate(from),
        to: toIsoDate(to, true),
      });
      const [listRes, summaryRes] = await Promise.all([
        api<Page<Expense> & { meta: Page<Expense>['meta'] & { totalAmount?: number } }>(`/expenses${query}`),
        api<ExpenseSummary>(`/expenses/summary${summaryQuery}`),
      ]);
      setData(asPage<Expense>(listRes, page, 10) as Page<Expense> & { meta: Page<Expense>['meta'] & { totalAmount?: number } });
      setSummary(summaryRes);
    } catch (error) {
      notify(error instanceof Error ? error.message : t('Unable to load expenses'), true);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [page, search, category, method, from, to, notify, t]);

  useEffect(() => { void load(); }, [load]);
  useLiveRefresh(() => load(true));
  useBranchRefresh(() => { setPage(1); void load(true); });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    const amount = Number(form.amount);
    if (!form.title.trim()) return notify(t('Expense title is required'), true);
    if (!Number.isFinite(amount) || amount <= 0) return notify(t('Enter a valid amount'), true);
    if (!form.expenseDate) return notify(t('Expense date is required'), true);
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        category: form.category,
        amount,
        expenseDate: toIsoDate(form.expenseDate),
        method: form.method || undefined,
        reference: form.reference.trim() || undefined,
        notes: form.notes.trim() || undefined,
      };
      if (editing) {
        await patch(`/expenses/${editing.id}`, payload);
        notify(t('Expense updated'));
      } else {
        await post('/expenses', payload);
        notify(t('Expense added'));
      }
      setForm(emptyForm());
      setEditing(null);
      setShowForm(false);
      if (page !== 1) setPage(1);
      else void load(true);
    } catch (error) {
      notify(error instanceof Error ? error.message : t('Unable to save expense'), true);
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (expense: Expense) => {
    setEditing(expense);
    setShowForm(true);
    setForm({
      title: expense.title,
      category: expense.category,
      amount: String(expense.amount),
      expenseDate: expense.expenseDate.slice(0, 10),
      method: expense.method || 'CASH',
      reference: expense.reference || '',
      notes: expense.notes || '',
    });
  };

  const remove = async () => {
    if (!confirmDelete) return;
    const target = confirmDelete;
    setConfirmDelete(null);
    try {
      await api(`/expenses/${target.id}`, { method: 'DELETE' });
      notify(t('Expense deleted'));
      void load(true);
    } catch (error) {
      notify(error instanceof Error ? error.message : t('Unable to delete expense'), true);
    }
  };

  const netProfit = summary?.netProfit ?? 0;
  const profitMargin = summary && summary.totalRevenue > 0 ? (netProfit / summary.totalRevenue) * 100 : 0;

  return (
    <>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div>
          <div className="eyebrow">{t('Finance')}</div>
          <h1 className="title">{t('Expenses')}</h1>
        </div>
        {canManage && !showForm && !editing ? (
          <button className="btn btn-primary" onClick={() => { setEditing(null); setForm(emptyForm()); setShowForm(true); }}>
            <Plus size={15} /> {t('Add expense')}
          </button>
        ) : null}
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div className="stat-label">{t('Total revenue')}</div>
            <span className="badge green"><TrendingUp size={13} /></span>
          </div>
          {loading && !summary ? <Skeleton width="60%" height={30} /> : <div className="stat-value">{money(summary?.totalRevenue ?? 0)}</div>}
          <div className="stat-hint">{t('{count} completed payments', { count: summary?.completedPayments ?? 0 })}</div>
        </div>
        <div className="stat-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div className="stat-label">{t('Total expenses')}</div>
            <span className="badge rose"><TrendingDown size={13} /></span>
          </div>
          {loading && !summary ? <Skeleton width="60%" height={30} /> : <div className="stat-value">{money(summary?.totalExpenses ?? 0)}</div>}
          <div className="stat-hint">{t('{count} expense records', { count: summary?.expenseCount ?? 0 })}</div>
        </div>
        <div className="stat-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div className="stat-label">{t('Net profit')}</div>
            <span className={`badge ${netProfit >= 0 ? 'green' : 'red'}`}><Wallet size={13} /></span>
          </div>
          {loading && !summary ? <Skeleton width="60%" height={30} /> : <div className="stat-value" style={{ color: netProfit >= 0 ? 'var(--green)' : 'var(--rose)' }}>{money(netProfit)}</div>}
          <div className="stat-hint">{netProfit >= 0 ? t('Revenue is above expenses') : t('Expenses are above revenue')}</div>
        </div>
        <div className="stat-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div className="stat-label">{t('Profit margin')}</div>
            <span className={`badge ${profitMargin >= 0 ? 'blue' : 'amber'}`}>%</span>
          </div>
          {loading && !summary ? <Skeleton width="60%" height={30} /> : <div className="stat-value" style={{ color: profitMargin >= 0 ? 'var(--green)' : 'var(--rose)' }}>{profitMargin.toFixed(1)}%</div>}
          <div className="stat-hint">{t('Net profit')}: {money(netProfit)}</div>
        </div>
      </div>

      {(showForm || editing) ? (
        <div style={{ marginBottom: 18 }}>
        <Card title={editing ? t('Edit expense') : t('Add expense')}>
          <form onSubmit={submit} className="form-grid">
            <label className="field">
              <span>{t('Title')}</span>
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={t('e.g. Rent, detergent, salary')} />
            </label>
            <label className="field">
              <span>{t('Category')}</span>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {categories.map((c) => <option key={c} value={c}>{humanStatus(c)}</option>)}
              </select>
            </label>
            <label className="field">
              <span>{t('Amount (ETB)')}</span>
              <input type="number" min="0" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="0.00" />
            </label>
            <label className="field">
              <span>{t('Expense date')}</span>
              <input type="date" value={form.expenseDate} onChange={(e) => setForm({ ...form, expenseDate: e.target.value })} />
            </label>
            <label className="field">
              <span>{t('Payment method')}</span>
              <select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
                {methods.map((m) => <option key={m} value={m}>{humanStatus(m)}</option>)}
              </select>
            </label>
            <label className="field">
              <span>{t('Reference')}</span>
              <input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} placeholder={t('Receipt or reference')} />
            </label>
            <label className="field" style={{ gridColumn: '1 / -1' }}>
              <span>{t('Notes')}</span>
              <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder={t('Details about this expense')} rows={3} />
            </label>
            <div style={{ display: 'flex', gap: 8, gridColumn: '1 / -1' }}>
              <button className="btn btn-primary" type="submit" disabled={saving || !canManage}>
                <Plus size={15} /> {saving ? t('Saving...') : editing ? t('Update expense') : t('Add expense')}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => { setEditing(null); setForm(emptyForm()); setShowForm(false); }}>
                {t('Cancel')}
              </button>
            </div>
          </form>
        </Card>
        </div>
      ) : null}

      <div style={{ marginBottom: 18 }}>
        <Card title={t('Expense breakdown')}>
          {!summary ? <SkeletonRows rows={5} columns={3} /> : summary.byCategory.length === 0 ? (
            <Empty title={t('No expenses yet')} message={t('Added expenses will appear here.')} />
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {summary.byCategory.map((row) => {
                const pct = summary.totalExpenses > 0 ? Math.round((row.amount / summary.totalExpenses) * 100) : 0;
                return (
                  <div key={row.category}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                      <span>{humanStatus(row.category)} <span className="cell-muted">({row.count})</span></span>
                      <strong>{money(row.amount)} <span className="cell-muted" style={{ fontWeight: 500 }}>({pct}%)</span></strong>
                    </div>
                    <div style={{ height: 8, background: 'var(--line)', borderRadius: 999, overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', background: 'var(--brand)', borderRadius: 999 }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <Card title={t('Expense list')}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: 12, marginBottom: 14 }}>
          <div className="search" style={{ width: 260 }}>
            <Search size={16} />
            <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder={t('Search title, reference, note')} />
          </div>
          <label className="field" style={{ minWidth: 160 }}>
            <span>{t('Category')}</span>
            <select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
              <option value="ALL">{t('All categories')}</option>
              {categories.map((c) => <option key={c} value={c}>{humanStatus(c)}</option>)}
            </select>
          </label>
          <label className="field" style={{ minWidth: 160 }}>
            <span>{t('Method')}</span>
            <select value={method} onChange={(e) => { setMethod(e.target.value); setPage(1); }}>
              <option value="ALL">{t('All methods')}</option>
              {methods.map((m) => <option key={m} value={m}>{humanStatus(m)}</option>)}
            </select>
          </label>
          <label className="field">
            <span>{t('From')}</span>
            <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
          </label>
          <label className="field">
            <span>{t('To')}</span>
            <input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
          </label>
          <button className="btn btn-secondary btn-sm" onClick={() => { setSearch(''); setCategory('ALL'); setMethod('ALL'); setFrom(''); setTo(''); setPage(1); }}>
            {t('Clear')}
          </button>
        </div>

        {loading && !data ? (
          <table><thead><tr><th>{t('Title')}</th><th>{t('Category')}</th><th>{t('Date')}</th><th>{t('Method')}</th><th>{t('Reference')}</th><th className="cell-right">{t('Amount')}</th><th></th></tr></thead><SkeletonRows rows={6} columns={7} /></table>
        ) : !data || data.items.length === 0 ? (
          <Empty title={t('No expenses found')} message={t('Try changing filters or add a new expense.')} />
        ) : (
          <>
            <table>
              <thead>
                <tr>
                  <th>{t('Title')}</th>
                  <th>{t('Category')}</th>
                  <th>{t('Date')}</th>
                  <th>{t('Method')}</th>
                  <th>{t('Reference')}</th>
                  <th className="cell-right">{t('Amount')}</th>
                  <th className="cell-right">{t('Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((expense) => (
                  <tr key={expense.id}>
                    <td>
                      <div className="cell-strong">{expense.title}</div>
                      {expense.notes ? <div className="cell-muted" style={{ fontSize: 12 }}>{expense.notes}</div> : null}
                    </td>
                    <td>{humanStatus(expense.category)}</td>
                    <td className="cell-muted">{new Date(expense.expenseDate).toLocaleDateString()}</td>
                    <td className="cell-muted">{expense.method ? humanStatus(expense.method) : 'â€”'}</td>
                    <td className="cell-muted">{expense.reference || 'â€”'}</td>
                    <td className="cell-right cell-strong">{money(Number(expense.amount), expense.currency)}</td>
                    <td className="cell-right">
                      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                        <button className="btn btn-secondary btn-sm" onClick={() => startEdit(expense)} title={t('Edit')}><Pencil size={14} /></button>
                        <button className="btn btn-secondary btn-sm" onClick={() => setConfirmDelete(expense)} title={t('Delete')}><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 18px', borderTop: '1px solid var(--line)' }}>
              <span className="cell-muted">
                {t('Page {page} of {pages} Â· {total} records', { page: data.meta.page, pages: Math.max(data.meta.pages, 1), total: data.meta.total })}
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-secondary btn-sm" disabled={page <= 1} onClick={() => setPage((v) => v - 1)}>{t('Previous')}</button>
                <button className="btn btn-secondary btn-sm" disabled={page >= data.meta.pages} onClick={() => setPage((v) => v + 1)}>{t('Next')}</button>
              </div>
            </div>
          </>
        )}
      </Card>

      {confirmDelete ? (
        <div
          onClick={() => setConfirmDelete(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, zIndex: 1000 }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ width: '100%', maxWidth: 440, background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 16, padding: 24, boxShadow: 'var(--shadow)' }}
          >
            <h3 style={{ margin: 0, fontSize: 18 }}>{t('Delete expense?')}</h3>
            <p className="cell-muted" style={{ marginTop: 8, marginBottom: 0 }}>{t('Delete "{title}"? This cannot be undone.', { title: confirmDelete.title })}</p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 18 }}>
              <button className="btn btn-secondary" onClick={() => setConfirmDelete(null)}>{t('Cancel')}</button>
              <button className="btn btn-danger" onClick={() => void remove()}>{t('Delete')}</button>
            </div>
          </div>
        </div>
      ) : null}
      {toast ? <Toast {...toast} /> : null}
    </>
  );
}

