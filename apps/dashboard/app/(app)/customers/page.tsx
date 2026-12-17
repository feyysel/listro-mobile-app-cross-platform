'use client';

import { Bell, KeyRound, Pencil, Plus, Power, Search, Trash2, UserPlus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Card, Empty, money, SkeletonRows, StatusBadge, Toast, dateTime } from '@/components/ui';
import { api, asPage, patch, post, qs } from '@/lib/api';
import { enumLabel, useI18n } from '@/lib/i18n';
import type { Page } from '@/lib/types';
import { useBranchRefresh } from '@/lib/branch';

interface CustomerRow {
  id: string;
  userId: string;
  firstName: string;
  lastName: string | null;
  email: string;
  phone: string | null;
  status: string;
  createdAt: string;
  notes: string | null;
  dateOfBirth: string | null;
  orders: number;
  activeOrders: number;
  lifetimeValue: number;
}

interface CustomerForm {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  password: string;
  notes: string;
  dateOfBirth: string;
  status: string;
}

const emptyForm: CustomerForm = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  password: '',
  notes: '',
  dateOfBirth: '',
  status: 'ACTIVE',
};

export default function CustomersPage() {
  const { lang, t } = useI18n();
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, pages: 1 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CustomerForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<Record<string, boolean>>({});

  const notify = useCallback((message: string, error?: boolean) => {
    setToast({ message, error });
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const query = qs({ page, limit: 10, search: search.trim() || undefined });
      const res = await api<Page<CustomerRow> | CustomerRow[]>(`/customers${query}`);
      const next = asPage<CustomerRow>(res, page, 10);
      setCustomers(next.items);
      setMeta(next.meta);
    } catch (error) {
      notify(error instanceof Error ? error.message : t('Unable to load customers'), true);
    } finally {
      setLoading(false);
    }
  }, [search, page, notify, t]);

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 300);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  useBranchRefresh(() => {
    setPage(1); setPage(1); void refresh();
  });

  function markPending(id: string, value: boolean) {
    setPending((current) => {
      const next = { ...current };
      if (value) next[id] = true;
      else delete next[id];
      return next;
    });
  }

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setShowForm(true);
  }

  function openEdit(customer: CustomerRow) {
    setEditingId(customer.id);
    setForm({
      firstName: customer.firstName,
      lastName: customer.lastName ?? '',
      email: customer.email,
      phone: customer.phone ?? '',
      password: '',
      notes: customer.notes ?? '',
      dateOfBirth: customer.dateOfBirth ? customer.dateOfBirth.slice(0, 10) : '',
      status: customer.status,
    });
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
  }

  async function saveCustomer(event: React.FormEvent) {
    event.preventDefault();
    if (!editingId && form.password.length < 8) {
      notify(t('Temporary password must be at least 8 characters'), true);
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        await patch(`/customers/${editingId}`, {
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim() || null,
          phone: form.phone.trim() || null,
          status: form.status,
          notes: form.notes.trim() || null,
          dateOfBirth: form.dateOfBirth || null,
        });
        notify(t('{name} updated', { name: form.firstName.trim() }));
      } else {
        await post('/customers', {
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim() || null,
          email: form.email.trim(),
          phone: form.phone.trim() || null,
          password: form.password,
          notes: form.notes.trim() || null,
          dateOfBirth: form.dateOfBirth || null,
        });
        notify(t('{name} added', { name: form.firstName.trim() }));
      }
      closeForm();
      await refresh();
    } catch (error) {
      notify(error instanceof Error ? error.message : t('Unable to save customer'), true);
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(customer: CustomerRow) {
    if (pending[customer.id]) return;
    const next = customer.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    markPending(customer.id, true);
    try {
      await patch(`/customers/${customer.id}`, { status: next });
      notify(
        next === 'ACTIVE'
          ? t('{name} can sign in again', { name: customer.firstName })
          : t('{name} can no longer sign in', { name: customer.firstName }),
      );
      await refresh();
    } catch (error) {
      notify(error instanceof Error ? error.message : t('Unable to update customer'), true);
    } finally {
      markPending(customer.id, false);
    }
  }

  async function resetPassword(customer: CustomerRow) {
    if (pending[customer.id]) return;
    const password = window.prompt(
      t('New password for {name}', { name: `${customer.firstName} ${customer.lastName ?? ''}`.trim() }),
    );
    if (password === null) return;
    if (password.length < 8) {
      notify(t('Password must be at least 8 characters'), true);
      return;
    }
    if (!window.confirm(t("Reset {name}'s password? Their other sessions will be signed out.", { name: customer.firstName }))) {
      return;
    }
    markPending(customer.id, true);
    try {
      await api(`/customers/${customer.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ password }),
      });
      notify(t('Password reset for {name}', { name: customer.firstName }));
    } catch (error) {
      notify(error instanceof Error ? error.message : t('Unable to reset password'), true);
    } finally {
      markPending(customer.id, false);
    }
  }

  async function sendNotification(customer: CustomerRow) {
    if (pending[customer.id]) return;
    const title = window.prompt(t('Notification title'), t('Message from Listro'));
    if (title === null) return;
    const message = window.prompt(t('Notification message'));
    if (message === null) return;
    if (!title.trim() || !message.trim()) {
      notify(t('Notification title and message are required'), true);
      return;
    }
    markPending(customer.id, true);
    try {
      await api(`/customers/${customer.id}/notify`, {
        method: 'POST',
        body: JSON.stringify({ title: title.trim(), message: message.trim() }),
      });
      notify(t('Notification sent to {name}', { name: customer.firstName }));
    } catch (error) {
      notify(error instanceof Error ? error.message : t('Unable to send notification'), true);
    } finally {
      markPending(customer.id, false);
    }
  }

  async function removeCustomer(customer: CustomerRow) {
    if (pending[customer.id]) return;
    if (customer.orders > 0) {
      notify(t('Customers with order history cannot be deleted. Deactivate instead.'), true);
      return;
    }
    if (!window.confirm(t("Delete {name}'s account? This cannot be undone.", { name: customer.firstName }))) return;
    markPending(customer.id, true);
    try {
      await api(`/customers/${customer.id}`, { method: 'DELETE' });
      notify(t("{name}'s account deleted", { name: customer.firstName }));
      await refresh();
    } catch (error) {
      notify(error instanceof Error ? error.message : t('Unable to delete customer'), true);
    } finally {
      markPending(customer.id, false);
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <div className="eyebrow">{t('Relationships')}</div>
          <h1 className="title">{t('Customers')}</h1>
          <p className="subtitle">{t('Create accounts, control access and keep customers informed.')}</p>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>
          <Plus size={16} /> {t('Add customer')}
        </button>
      </div>

      {showForm ? (
        <Card
          title={editingId ? t('Edit customer') : t('New customer')}
          subtitle={editingId ? t('Email addresses cannot be changed here.') : t('Create an account and share the temporary password with the customer.')}
          action={
            <button className="link-button" onClick={closeForm} disabled={saving}>
              {t('Cancel')}
            </button>
          }
        >
          <form onSubmit={saveCustomer}>
            <div className="grid three">
              <div className="field">
                <label htmlFor="customer-first-name">{t('First name')}</label>
                <input
                  id="customer-first-name"
                  value={form.firstName}
                  onChange={(event) => setForm({ ...form, firstName: event.target.value })}
                  maxLength={80}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="customer-last-name">{t('Last name')}</label>
                <input
                  id="customer-last-name"
                  value={form.lastName}
                  onChange={(event) => setForm({ ...form, lastName: event.target.value })}
                  maxLength={80}
                />
              </div>
              <div className="field">
                <label htmlFor="customer-email">{t('Email')}</label>
                <input
                  id="customer-email"
                  type="email"
                  value={form.email}
                  onChange={(event) => setForm({ ...form, email: event.target.value })}
                  maxLength={180}
                  disabled={Boolean(editingId)}
                  required
                />
              </div>
            </div>
            <div className="grid three">
              <div className="field">
                <label htmlFor="customer-phone">{t('Phone')}</label>
                <input
                  id="customer-phone"
                  type="tel"
                  value={form.phone}
                  onChange={(event) => setForm({ ...form, phone: event.target.value })}
                  maxLength={20}
                  placeholder={t('Optional')}
                />
              </div>
              <div className="field">
                <label htmlFor="customer-dob">{t('Date of birth')}</label>
                <input
                  id="customer-dob"
                  type="date"
                  value={form.dateOfBirth}
                  onChange={(event) => setForm({ ...form, dateOfBirth: event.target.value })}
                />
              </div>
              {editingId ? (
                <div className="field">
                  <label htmlFor="customer-status">{t('Status')}</label>
                  <select
                    id="customer-status"
                    value={form.status}
                    onChange={(event) => setForm({ ...form, status: event.target.value })}
                  >
                    <option value="ACTIVE">{enumLabel('ACTIVE', lang)}</option>
                    <option value="INACTIVE">{enumLabel('INACTIVE', lang)}</option>
                    <option value="SUSPENDED">{enumLabel('SUSPENDED', lang)}</option>
                  </select>
                </div>
              ) : (
                <div className="field">
                  <label htmlFor="customer-password">{t('Temporary password')}</label>
                  <input
                    id="customer-password"
                    type="password"
                    value={form.password}
                    onChange={(event) => setForm({ ...form, password: event.target.value })}
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    required
                  />
                </div>
              )}
            </div>
            <div className="field">
              <label htmlFor="customer-notes">{t('Notes')}</label>
              <textarea
                id="customer-notes"
                value={form.notes}
                onChange={(event) => setForm({ ...form, notes: event.target.value })}
                maxLength={1000}
                rows={2}
                placeholder={t('Optional internal notes')}
                style={{ resize: 'vertical' }}
              />
            </div>
            <button className="btn btn-primary" disabled={saving}>
              {saving ? <span className="spinner spinner-sm" /> : <UserPlus size={16} />}
              {saving ? t('Saving...') : editingId ? t('Save changes') : t('Create customer')}
            </button>
          </form>
        </Card>
      ) : null}

      <div className="filters" style={{ marginTop: showForm ? 18 : 0 }}>
        <div className="search" style={{ width: 320 }}>
          <Search size={16} />
          <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder={t('Search name, email or phone')} />
        </div>
        <span className="badge blue">{t('{count} customers', { count: meta.total })}</span>
      </div>

      <Card title={t('Customer directory')} subtitle={t('Deactivate accounts to block sign-in without losing history.')} bodyClassName="table-wrap">
        {loading && customers.length === 0 ? (
          <table>
            <thead>
              <tr>
                <th>{t('Customer')}</th>
                <th>{t('Contact')}</th>
                <th>{t('Status')}</th>
                <th className="cell-right">{t('Orders')}</th>
                <th className="cell-right">{t('Active')}</th>
                <th className="cell-right">{t('Lifetime value')}</th>
                <th className="cell-right">{t('Joined')}</th>
                <th className="cell-right">{t('Actions')}</th>
              </tr>
            </thead>
            <SkeletonRows rows={6} columns={8} />
          </table>
        ) : customers.length === 0 ? (
          <Empty title={t('No customers found')} message={t('Try another search term or add a customer.')} />
        ) : (
          <table>
            <thead>
              <tr>
                <th>{t('Customer')}</th>
                <th>{t('Contact')}</th>
                <th>{t('Status')}</th>
                <th className="cell-right">{t('Orders')}</th>
                <th className="cell-right">{t('Active')}</th>
                <th className="cell-right">{t('Lifetime value')}</th>
                <th className="cell-right">{t('Joined')}</th>
                <th className="cell-right">{t('Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((customer) => (
                <tr key={customer.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="avatar">{`${customer.firstName[0] ?? ''}${customer.lastName?.[0] ?? ''}`.toUpperCase()}</span>
                      <div>
                        <div className="cell-strong">{customer.firstName} {customer.lastName ?? ''}</div>
                        <div className="cell-muted">{customer.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="cell-muted">{customer.phone ?? '-'}</td>
                  <td><StatusBadge status={customer.status} /></td>
                  <td className="cell-right">{customer.orders}</td>
                  <td className="cell-right">{customer.activeOrders}</td>
                  <td className="cell-right cell-strong">{money(customer.lifetimeValue)}</td>
                  <td className="cell-right cell-muted">{dateTime(customer.createdAt)}</td>
                  <td>
                    <div className="drawer-actions" style={{ justifyContent: 'flex-end' }}>
                      <button className="btn btn-secondary btn-sm" onClick={() => openEdit(customer)}>
                        <Pencil size={14} /> {t('Edit')}
                      </button>
                      <button
                        className={`btn btn-sm ${customer.status === 'ACTIVE' ? 'btn-danger' : 'btn-primary'}`}
                        disabled={Boolean(pending[customer.id])}
                        onClick={() => void toggleStatus(customer)}
                      >
                        {pending[customer.id] ? <span className="spinner spinner-sm" /> : <Power size={14} />}
                        {customer.status === 'ACTIVE' ? t('Deactivate') : t('Activate')}
                      </button>
                      <button
                        className="btn btn-secondary btn-sm"
                        disabled={Boolean(pending[customer.id])}
                        onClick={() => void resetPassword(customer)}
                      >
                        <KeyRound size={14} /> {t('Reset')}
                      </button>
                      <button
                        className="btn btn-secondary btn-sm"
                        disabled={Boolean(pending[customer.id])}
                        onClick={() => void sendNotification(customer)}
                      >
                        <Bell size={14} /> {t('Notify')}
                      </button>
                      <button
                        className="btn btn-danger btn-sm"
                        disabled={Boolean(pending[customer.id]) || customer.orders > 0}
                        title={
                          customer.orders > 0
                            ? t('Customers with order history must be deactivated instead')
                            : undefined
                        }
                        onClick={() => void removeCustomer(customer)}
                      >
                        <Trash2 size={14} /> {t('Remove')}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '16px 18px', borderTop: '1px solid var(--line)' }}>
          <span className="cell-muted">{t('Page {page} of {pages} · {count} customers', { page: meta.page, pages: Math.max(meta.pages, 1), count: meta.total })}</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-secondary btn-sm" disabled={page <= 1 || loading} onClick={() => setPage((v) => Math.max(1, v - 1))}>{t('Previous')}</button>
            <button className="btn btn-secondary btn-sm" disabled={page >= meta.pages || loading} onClick={() => setPage((v) => v + 1)}>{t('Next')}</button>
          </div>
        </div>
      </Card>
      {toast ? <Toast {...toast} /> : null}
    </>
  );
}
