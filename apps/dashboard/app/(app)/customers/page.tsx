'use client';

import { Bell, KeyRound, Pencil, Plus, Power, Search, Trash2, UserPlus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Card, Empty, money, SkeletonRows, StatusBadge, Toast, dateTime } from '@/components/ui';
import { api, asPage, patch, post, qs } from '@/lib/api';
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
      notify(error instanceof Error ? error.message : 'Unable to load customers', true);
    } finally {
      setLoading(false);
    }
  }, [search, page, notify]);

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
      notify('Temporary password must be at least 8 characters', true);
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
        notify(`${form.firstName.trim()} updated`);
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
        notify(`${form.firstName.trim()} added`);
      }
      closeForm();
      await refresh();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to save customer', true);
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
          ? `${customer.firstName} can sign in again`
          : `${customer.firstName} can no longer sign in`,
      );
      await refresh();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to update customer', true);
    } finally {
      markPending(customer.id, false);
    }
  }

  async function resetPassword(customer: CustomerRow) {
    if (pending[customer.id]) return;
    const password = window.prompt(
      `New password for ${customer.firstName} ${customer.lastName ?? ''}`.trim(),
    );
    if (password === null) return;
    if (password.length < 8) {
      notify('Password must be at least 8 characters', true);
      return;
    }
    if (!window.confirm(`Reset ${customer.firstName}'s password? Their other sessions will be signed out.`)) {
      return;
    }
    markPending(customer.id, true);
    try {
      await api(`/customers/${customer.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ password }),
      });
      notify(`Password reset for ${customer.firstName}`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to reset password', true);
    } finally {
      markPending(customer.id, false);
    }
  }

  async function sendNotification(customer: CustomerRow) {
    if (pending[customer.id]) return;
    const title = window.prompt('Notification title', 'Message from Listro');
    if (title === null) return;
    const message = window.prompt('Notification message');
    if (message === null) return;
    if (!title.trim() || !message.trim()) {
      notify('Notification title and message are required', true);
      return;
    }
    markPending(customer.id, true);
    try {
      await api(`/customers/${customer.id}/notify`, {
        method: 'POST',
        body: JSON.stringify({ title: title.trim(), message: message.trim() }),
      });
      notify(`Notification sent to ${customer.firstName}`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to send notification', true);
    } finally {
      markPending(customer.id, false);
    }
  }

  async function removeCustomer(customer: CustomerRow) {
    if (pending[customer.id]) return;
    if (customer.orders > 0) {
      notify('Customers with order history cannot be deleted. Deactivate instead.', true);
      return;
    }
    if (!window.confirm(`Delete ${customer.firstName}'s account? This cannot be undone.`)) return;
    markPending(customer.id, true);
    try {
      await api(`/customers/${customer.id}`, { method: 'DELETE' });
      notify(`${customer.firstName}'s account deleted`);
      await refresh();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to delete customer', true);
    } finally {
      markPending(customer.id, false);
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <div className="eyebrow">Relationships</div>
          <h1 className="title">Customers</h1>
          <p className="subtitle">Create accounts, control access and keep customers informed.</p>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>
          <Plus size={16} /> Add customer
        </button>
      </div>

      {showForm ? (
        <Card
          title={editingId ? 'Edit customer' : 'New customer'}
          subtitle={editingId ? 'Email addresses cannot be changed here.' : 'Create an account and share the temporary password with the customer.'}
          action={
            <button className="link-button" onClick={closeForm} disabled={saving}>
              Cancel
            </button>
          }
        >
          <form onSubmit={saveCustomer}>
            <div className="grid three">
              <div className="field">
                <label htmlFor="customer-first-name">First name</label>
                <input
                  id="customer-first-name"
                  value={form.firstName}
                  onChange={(event) => setForm({ ...form, firstName: event.target.value })}
                  maxLength={80}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="customer-last-name">Last name</label>
                <input
                  id="customer-last-name"
                  value={form.lastName}
                  onChange={(event) => setForm({ ...form, lastName: event.target.value })}
                  maxLength={80}
                />
              </div>
              <div className="field">
                <label htmlFor="customer-email">Email</label>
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
                <label htmlFor="customer-phone">Phone</label>
                <input
                  id="customer-phone"
                  type="tel"
                  value={form.phone}
                  onChange={(event) => setForm({ ...form, phone: event.target.value })}
                  maxLength={20}
                  placeholder="Optional"
                />
              </div>
              <div className="field">
                <label htmlFor="customer-dob">Date of birth</label>
                <input
                  id="customer-dob"
                  type="date"
                  value={form.dateOfBirth}
                  onChange={(event) => setForm({ ...form, dateOfBirth: event.target.value })}
                />
              </div>
              {editingId ? (
                <div className="field">
                  <label htmlFor="customer-status">Status</label>
                  <select
                    id="customer-status"
                    value={form.status}
                    onChange={(event) => setForm({ ...form, status: event.target.value })}
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                    <option value="SUSPENDED">Suspended</option>
                  </select>
                </div>
              ) : (
                <div className="field">
                  <label htmlFor="customer-password">Temporary password</label>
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
              <label htmlFor="customer-notes">Notes</label>
              <textarea
                id="customer-notes"
                value={form.notes}
                onChange={(event) => setForm({ ...form, notes: event.target.value })}
                maxLength={1000}
                rows={2}
                placeholder="Optional internal notes"
                style={{ resize: 'vertical' }}
              />
            </div>
            <button className="btn btn-primary" disabled={saving}>
              {saving ? <span className="spinner spinner-sm" /> : <UserPlus size={16} />}
              {saving ? 'Saving...' : editingId ? 'Save changes' : 'Create customer'}
            </button>
          </form>
        </Card>
      ) : null}

      <div className="filters" style={{ marginTop: showForm ? 18 : 0 }}>
        <div className="search" style={{ width: 320 }}>
          <Search size={16} />
          <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search name, email or phone" />
        </div>
        <span className="badge blue">{meta.total} customers</span>
      </div>

      <Card title="Customer directory" subtitle="Deactivate accounts to block sign-in without losing history." bodyClassName="table-wrap">
        {loading && customers.length === 0 ? (
          <table>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Contact</th>
                <th>Status</th>
                <th className="cell-right">Orders</th>
                <th className="cell-right">Active</th>
                <th className="cell-right">Lifetime value</th>
                <th className="cell-right">Joined</th>
                <th className="cell-right">Actions</th>
              </tr>
            </thead>
            <SkeletonRows rows={6} columns={8} />
          </table>
        ) : customers.length === 0 ? (
          <Empty title="No customers found" message="Try another search term or add a customer." />
        ) : (
          <table>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Contact</th>
                <th>Status</th>
                <th className="cell-right">Orders</th>
                <th className="cell-right">Active</th>
                <th className="cell-right">Lifetime value</th>
                <th className="cell-right">Joined</th>
                <th className="cell-right">Actions</th>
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
                        <Pencil size={14} /> Edit
                      </button>
                      <button
                        className={`btn btn-sm ${customer.status === 'ACTIVE' ? 'btn-danger' : 'btn-primary'}`}
                        disabled={Boolean(pending[customer.id])}
                        onClick={() => void toggleStatus(customer)}
                      >
                        {pending[customer.id] ? <span className="spinner spinner-sm" /> : <Power size={14} />}
                        {customer.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        className="btn btn-secondary btn-sm"
                        disabled={Boolean(pending[customer.id])}
                        onClick={() => void resetPassword(customer)}
                      >
                        <KeyRound size={14} /> Reset
                      </button>
                      <button
                        className="btn btn-secondary btn-sm"
                        disabled={Boolean(pending[customer.id])}
                        onClick={() => void sendNotification(customer)}
                      >
                        <Bell size={14} /> Notify
                      </button>
                      <button
                        className="btn btn-danger btn-sm"
                        disabled={Boolean(pending[customer.id]) || customer.orders > 0}
                        title={
                          customer.orders > 0
                            ? 'Customers with order history must be deactivated instead'
                            : undefined
                        }
                        onClick={() => void removeCustomer(customer)}
                      >
                        <Trash2 size={14} /> Remove
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '16px 18px', borderTop: '1px solid var(--line)' }}>
          <span className="cell-muted">Page {meta.page} of {Math.max(meta.pages, 1)} · {meta.total} customers</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-secondary btn-sm" disabled={page <= 1 || loading} onClick={() => setPage((v) => Math.max(1, v - 1))}>Previous</button>
            <button className="btn btn-secondary btn-sm" disabled={page >= meta.pages || loading} onClick={() => setPage((v) => v + 1)}>Next</button>
          </div>
        </div>
      </Card>
      {toast ? <Toast {...toast} /> : null}
    </>
  );
}
