'use client';

import { Building2, Pencil, Plus, Power } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Card, Empty, Skeleton, StatusBadge, Toast } from '@/components/ui';
import { api, asPage, patch, post, qs } from '@/lib/api';
import { useStoredUser } from '@/lib/session';
import type { Page, SessionUser } from '@/lib/types';

interface BranchApiItem {
  id: string;
  name: string;
  code: string;
  phone: string | null;
  email: string | null;
  address: string;
  city: string;
  subCity: string | null;
  woreda: string | null;
  latitude: number | null;
  longitude: number | null;
  status: string;
  _count: { orders: number; employees: number };
}

interface BranchForm {
  name: string;
  code: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  subCity: string;
  woreda: string;
  latitude: string;
  longitude: string;
  status: string;
}

const emptyForm: BranchForm = {
  name: '',
  code: '',
  phone: '',
  email: '',
  address: '',
  city: '',
  subCity: '',
  woreda: '',
  latitude: '',
  longitude: '',
  status: 'ACTIVE',
};

export default function BranchesPage() {
  const user = useStoredUser<SessionUser>();
  const [branches, setBranches] = useState<BranchApiItem[]>([]);
  const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, pages: 1 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<BranchForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<Record<string, boolean>>({});

  const notify = useCallback((message: string, error?: boolean) => {
    setToast({ message, error });
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<Page<BranchApiItem> | BranchApiItem[]>(`/branches${qs({ page, limit: 10 })}`);
      const next = asPage<BranchApiItem>(res, page, 10);
      setBranches(next.items);
      setMeta(next.meta);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to load branches', true);
    } finally {
      setLoading(false);
    }
  }, [notify, page]);

  useEffect(() => {
    void load();
  }, [load]);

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

  function openEdit(branch: BranchApiItem) {
    setEditingId(branch.id);
    setForm({
      name: branch.name,
      code: branch.code,
      phone: branch.phone ?? '',
      email: branch.email ?? '',
      address: branch.address,
      city: branch.city,
      subCity: branch.subCity ?? '',
      woreda: branch.woreda ?? '',
      latitude: branch.latitude?.toString() ?? '',
      longitude: branch.longitude?.toString() ?? '',
      status: branch.status,
    });
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
  }

  async function saveBranch(event: React.FormEvent) {
    event.preventDefault();
    const latitude = form.latitude.trim() ? Number(form.latitude) : null;
    const longitude = form.longitude.trim() ? Number(form.longitude) : null;
    if (latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) {
      notify('Latitude must be between -90 and 90', true);
      return;
    }
    if (longitude !== null && (!Number.isFinite(longitude) || longitude < -180 || longitude > 180)) {
      notify('Longitude must be between -180 and 180', true);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        code: form.code.trim(),
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        address: form.address.trim(),
        city: form.city.trim(),
        subCity: form.subCity.trim() || null,
        woreda: form.woreda.trim() || null,
        latitude,
        longitude,
        status: form.status,
      };
      if (editingId) {
        await patch(`/branches/${editingId}`, payload);
        notify(`${payload.name} updated`);
      } else {
        await post('/branches', payload);
        notify(`${payload.name} created`);
      }
      closeForm();
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to save branch', true);
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(branch: BranchApiItem) {
    if (pending[branch.id]) return;
    const next = branch.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    markPending(branch.id, true);
    try {
      await patch(`/branches/${branch.id}`, { status: next });
      notify(`${branch.name} is now ${next.toLowerCase()}`);
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to update branch', true);
    } finally {
      markPending(branch.id, false);
    }
  }

  if (user && user.role !== 'ADMIN') {
    return (
      <Card title="Admins only" subtitle="Branch management">
        <Empty
          title="You do not have access"
          message="Only an administrator can create and manage branches."
        />
      </Card>
    );
  }

  return (
    <>
      <div className="page-header">
        <div>
          <div className="eyebrow">Network</div>
          <h1 className="title">Branches</h1>
          <p className="subtitle">Create cleaning centers, keep contact details current and control availability.</p>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>
          <Plus size={16} /> Add branch
        </button>
      </div>

      {showForm ? (
        <Card
          title={editingId ? 'Edit branch' : 'New branch'}
          subtitle="Customers, orders and team accounts are grouped by branch."
          action={
            <button className="link-button" onClick={closeForm} disabled={saving}>
              Cancel
            </button>
          }
        >
          <form onSubmit={saveBranch}>
            <div className="grid three">
              <div className="field">
                <label htmlFor="branch-name">Branch name</label>
                <input
                  id="branch-name"
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  maxLength={120}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="branch-code">Branch code</label>
                <input
                  id="branch-code"
                  value={form.code}
                  onChange={(event) => setForm({ ...form, code: event.target.value })}
                  maxLength={40}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="branch-status">Status</label>
                <select
                  id="branch-status"
                  value={form.status}
                  onChange={(event) => setForm({ ...form, status: event.target.value })}
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </div>
            </div>
            <div className="grid three">
              <div className="field">
                <label htmlFor="branch-phone">Phone</label>
                <input
                  id="branch-phone"
                  type="tel"
                  value={form.phone}
                  onChange={(event) => setForm({ ...form, phone: event.target.value })}
                  maxLength={30}
                  placeholder="Optional"
                />
              </div>
              <div className="field">
                <label htmlFor="branch-email">Email</label>
                <input
                  id="branch-email"
                  type="email"
                  value={form.email}
                  onChange={(event) => setForm({ ...form, email: event.target.value })}
                  maxLength={180}
                  placeholder="Optional"
                />
              </div>
              <div className="field">
                <label htmlFor="branch-city">City</label>
                <input
                  id="branch-city"
                  value={form.city}
                  onChange={(event) => setForm({ ...form, city: event.target.value })}
                  maxLength={80}
                  required
                />
              </div>
            </div>
            <div className="grid three">
              <div className="field">
                <label htmlFor="branch-subcity">Sub-city</label>
                <input
                  id="branch-subcity"
                  value={form.subCity}
                  onChange={(event) => setForm({ ...form, subCity: event.target.value })}
                  maxLength={80}
                  placeholder="Optional"
                />
              </div>
              <div className="field">
                <label htmlFor="branch-woreda">Woreda</label>
                <input
                  id="branch-woreda"
                  value={form.woreda}
                  onChange={(event) => setForm({ ...form, woreda: event.target.value })}
                  maxLength={80}
                  placeholder="Optional"
                />
              </div>
              <div className="field">
                <label htmlFor="branch-address">Address</label>
                <input
                  id="branch-address"
                  value={form.address}
                  onChange={(event) => setForm({ ...form, address: event.target.value })}
                  maxLength={240}
                  required
                />
              </div>
            </div>
            <div className="grid two">
              <div className="field">
                <label htmlFor="branch-latitude">Latitude</label>
                <input
                  id="branch-latitude"
                  type="number"
                  step="any"
                  min="-90"
                  max="90"
                  value={form.latitude}
                  onChange={(event) => setForm({ ...form, latitude: event.target.value })}
                  placeholder="Optional"
                />
              </div>
              <div className="field">
                <label htmlFor="branch-longitude">Longitude</label>
                <input
                  id="branch-longitude"
                  type="number"
                  step="any"
                  min="-180"
                  max="180"
                  value={form.longitude}
                  onChange={(event) => setForm({ ...form, longitude: event.target.value })}
                  placeholder="Optional"
                />
              </div>
            </div>
            <button className="btn btn-primary" disabled={saving}>
              {saving ? <span className="spinner spinner-sm" /> : <Building2 size={16} />}
              {saving ? 'Saving...' : editingId ? 'Save changes' : 'Create branch'}
            </button>
          </form>
        </Card>
      ) : null}

      <div style={{ marginTop: showForm ? 18 : 0 }}>
        <Card title="Cleaning centers" subtitle="Inactive branches stay in history but stop new branch work." bodyClassName="table-wrap">
          {loading ? (
            <table>
              <thead>
                <tr>
                  <th>Branch</th>
                  <th>Location</th>
                  <th>Contact</th>
                  <th className="cell-right">Team</th>
                  <th className="cell-right">Orders</th>
                  <th>Status</th>
                  <th className="cell-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: 4 }).map((_, index) => (
                  <tr key={index}>
                    <td><Skeleton width="65%" height={13} /></td>
                    <td><Skeleton width="80%" height={11} /></td>
                    <td><Skeleton width="65%" height={11} /></td>
                    <td><Skeleton width={30} height={11} /></td>
                    <td><Skeleton width={30} height={11} /></td>
                    <td><Skeleton width={54} height={20} radius={999} /></td>
                    <td><Skeleton width={120} height={28} radius={9} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : branches.length === 0 ? (
            <Empty title="No branches yet" message="Create your first cleaning center." />
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Branch</th>
                  <th>Location</th>
                  <th>Contact</th>
                  <th className="cell-right">Team</th>
                  <th className="cell-right">Orders</th>
                  <th>Status</th>
                  <th className="cell-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {branches.map((branch) => (
                  <tr key={branch.id}>
                    <td>
                      <div className="cell-strong">{branch.name}</div>
                      <div className="cell-muted">{branch.code}</div>
                    </td>
                    <td>
                      <div>{branch.address}</div>
                      <div className="cell-muted">
                        {[branch.city, branch.subCity, branch.woreda].filter(Boolean).join(', ')}
                      </div>
                    </td>
                    <td>
                      <div>{branch.phone || '-'}</div>
                      <div className="cell-muted">{branch.email || '-'}</div>
                    </td>
                    <td className="cell-right">{branch._count.employees}</td>
                    <td className="cell-right">{branch._count.orders}</td>
                    <td><StatusBadge status={branch.status} /></td>
                    <td>
                      <div className="drawer-actions" style={{ justifyContent: 'flex-end' }}>
                        <button className="btn btn-secondary btn-sm" onClick={() => openEdit(branch)}>
                          <Pencil size={14} /> Edit
                        </button>
                        <button
                          className={`btn btn-sm ${branch.status === 'ACTIVE' ? 'btn-danger' : 'btn-primary'}`}
                          disabled={Boolean(pending[branch.id])}
                          onClick={() => void toggleStatus(branch)}
                        >
                          {pending[branch.id] ? <span className="spinner spinner-sm" /> : <Power size={14} />}
                          {branch.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 14 }}>
        <span className="cell-muted">Page {meta.page} of {Math.max(meta.pages, 1)} · {meta.total} total</span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-secondary btn-sm" disabled={page <= 1 || loading} onClick={() => setPage((v) => Math.max(1, v - 1))}>Previous</button>
          <button className="btn btn-secondary btn-sm" disabled={page >= meta.pages || loading} onClick={() => setPage((v) => v + 1)}>Next</button>
        </div>
      </div>
      {toast ? <Toast {...toast} /> : null}
    </>
  );
}
