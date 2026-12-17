'use client';

import { Pencil, Plus, RotateCcw, Tag, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Card, Empty, Skeleton, Toast, money } from '@/components/ui';
import { api, asPage, patch, post, qs } from '@/lib/api';
import type { Page } from '@/lib/types';
import { useSelectedBranchId } from '@/lib/branch';
import { useStoredUser } from '@/lib/session';
import type { CleaningService, SessionUser } from '@/lib/types';

interface ServiceForm {
  name: string;
  description: string;
  duration: string;
  price: string;
}

const emptyForm: ServiceForm = {
  name: '',
  description: '',
  duration: '',
  price: '',
};

function primaryBranch(service: CleaningService) {
  return service.branchServices.find((branch) => branch.isActive) ?? service.branchServices[0];
}

function priceLabel(service: CleaningService) {
  const branch = primaryBranch(service);
  return branch ? money(branch.price) : '—';
}

export default function ServicesPage() {
  const user = useStoredUser<SessionUser>();
  const selectedBranchId = useSelectedBranchId();

  const [services, setServices] = useState<CleaningService[]>([]);
  const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, pages: 1 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<ServiceForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);

  const notify = useCallback((message: string, error?: boolean) => {
    setToast({ message, error });
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query = qs({ includeInactive: true, branchId: selectedBranchId || undefined, page, limit: 10 });
      const result = await api<Page<CleaningService> | CleaningService[]>(`/services${query}`);
      const next = asPage<CleaningService>(result, page, 10);
      setServices(next.items);
      setMeta(next.meta);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to load services', true);
    } finally {
      setLoading(false);
    }
  }, [notify, selectedBranchId, page]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setPage(1); }, [selectedBranchId]);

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

  function openEdit(service: CleaningService) {
    const branch = primaryBranch(service);
    setEditingId(service.id);
    setForm({
      name: service.name,
      description: service.description ?? '',
      duration: service.estimatedDurationMinutes?.toString() ?? '',
      price: branch ? String(branch.price) : '',
    });
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
  }

  async function saveService(event: React.FormEvent) {
    event.preventDefault();
    const name = form.name.trim();
    const price = Number(form.price);
    const durationText = form.duration.trim();
    const duration = durationText ? Number(durationText) : null;

    if (name.length < 2) {
      notify('Service name must be at least 2 characters', true);
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      notify('Enter a valid price greater than zero', true);
      return;
    }
    if (duration !== null && (!Number.isInteger(duration) || duration <= 0)) {
      notify('Duration must be a positive whole number of minutes', true);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name,
        description: form.description.trim() || null,
        estimatedDurationMinutes: duration,
        price,
        ...(selectedBranchId ? { branchId: selectedBranchId } : {}),
      };
      if (editingId) {
        await patch<CleaningService>(`/services/${editingId}`, payload);
        notify(`${name} updated`);
      } else {
        await post<CleaningService>('/services', payload);
        notify(`${name} added to the customer catalog`);
      }
      closeForm();
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to save service', true);
    } finally {
      setSaving(false);
    }
  }

  async function removeService(service: CleaningService) {
    if (pending[service.id]) return;
    if (
      !window.confirm(
        `Remove ${service.name} from customers? Existing orders keep their history and you can restore it later.`,
      )
    ) {
      return;
    }
    markPending(service.id, true);
    try {
      await api(`/services/${service.id}`, { method: 'DELETE' });
      notify(`${service.name} removed from customers`);
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to remove service', true);
    } finally {
      markPending(service.id, false);
    }
  }

  async function restoreService(service: CleaningService) {
    if (pending[service.id]) return;
    markPending(service.id, true);
    try {
      await patch(`/services/${service.id}`, { isActive: true });
      notify(`${service.name} is visible to customers again`);
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to restore service', true);
    } finally {
      markPending(service.id, false);
    }
  }

  if (user && user.role !== 'ADMIN') {
    return (
      <Card title="Admins only" subtitle="Cleaning service management">
        <Empty
          title="You do not have access"
          message="Only an administrator can add, edit or remove customer cleaning services."
        />
      </Card>
    );
  }

  return (
    <>
      <div className="page-header">
        <div>
          <div className="eyebrow">Catalog</div>
          <h1 className="title">Cleaning services</h1>
          <p className="subtitle">
            Add, edit and remove the services customers see when they book a clean.
          </p>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>
          <Plus size={16} /> Add service
        </button>
      </div>

      {showForm ? (
        <Card
          title={editingId ? 'Edit service' : 'New service'}
          subtitle="Price is applied to the primary active branch."
          action={
            <button className="link-button" onClick={closeForm} disabled={saving}>
              Cancel
            </button>
          }
        >
          <form onSubmit={saveService}>
            <div className="grid two">
              <div className="field">
                <label htmlFor="service-name">Service name</label>
                <input
                  id="service-name"
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  maxLength={120}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="service-price">Price (ETB)</label>
                <input
                  id="service-price"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={form.price}
                  onChange={(event) => setForm({ ...form, price: event.target.value })}
                  required
                />
              </div>
            </div>
            <div className="grid two">
              <div className="field">
                <label htmlFor="service-duration">Duration (minutes)</label>
                <input
                  id="service-duration"
                  type="number"
                  min="1"
                  step="1"
                  value={form.duration}
                  onChange={(event) => setForm({ ...form, duration: event.target.value })}
                  placeholder="Optional"
                />
              </div>
              <div className="field">
                <label htmlFor="service-description">Description</label>
                <textarea
                  id="service-description"
                  value={form.description}
                  onChange={(event) => setForm({ ...form, description: event.target.value })}
                  maxLength={500}
                  rows={3}
                  placeholder="A short description customers will see"
                  style={{ resize: 'vertical' }}
                />
              </div>
            </div>
            <button className="btn btn-primary" disabled={saving}>
              {saving ? <span className="spinner spinner-sm" /> : <Tag size={16} />}
              {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add service'}
            </button>
          </form>
        </Card>
      ) : null}

      <div style={{ marginTop: showForm ? 18 : 0 }}>
        <Card
          title="Customer catalog"
          subtitle="Inactive services stay hidden from the mobile app."
          bodyClassName="table-wrap"
        >
          {loading ? (
            <table>
              <thead>
                <tr>
                  <th>Service</th>
                  <th>Description</th>
                  <th className="cell-right">Duration</th>
                  <th className="cell-right">Price</th>
                  <th>Status</th>
                  <th className="cell-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: 4 }).map((_, index) => (
                  <tr key={index}>
                    <td><Skeleton width="60%" height={13} /></td>
                    <td><Skeleton width="85%" height={11} /></td>
                    <td><Skeleton width={44} height={11} /></td>
                    <td><Skeleton width={64} height={11} /></td>
                    <td><Skeleton width={54} height={20} radius={999} /></td>
                    <td><Skeleton width={120} height={28} radius={9} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : services.length === 0 ? (
            <Empty
              title="No services yet"
              message="Add your first cleaning service so customers can book it."
            />
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Service</th>
                  <th>Description</th>
                  <th className="cell-right">Duration</th>
                  <th className="cell-right">Price</th>
                  <th>Status</th>
                  <th className="cell-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {services.map((service) => (
                  <tr key={service.id}>
                    <td className="cell-strong">{service.name}</td>
                    <td className="cell-muted" style={{ maxWidth: 320 }}>
                      {service.description || '—'}
                    </td>
                    <td className="cell-right">
                      {service.estimatedDurationMinutes ? `${service.estimatedDurationMinutes} min` : '—'}
                    </td>
                    <td className="cell-right cell-strong">{priceLabel(service)}</td>
                    <td>
                      <span className={`badge ${service.isActive ? 'green' : 'rose'}`}>
                        {service.isActive ? 'Visible' : 'Removed'}
                      </span>
                    </td>
                    <td>
                      <div className="drawer-actions" style={{ justifyContent: 'flex-end' }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          disabled={Boolean(pending[service.id])}
                          onClick={() => openEdit(service)}
                        >
                          <Pencil size={14} /> Edit
                        </button>
                        {service.isActive ? (
                          <button
                            className="btn btn-danger btn-sm"
                            disabled={Boolean(pending[service.id])}
                            onClick={() => void removeService(service)}
                          >
                            {pending[service.id] ? <span className="spinner spinner-sm" /> : <Trash2 size={14} />}
                            Remove
                          </button>
                        ) : (
                          <button
                            className="btn btn-primary btn-sm"
                            disabled={Boolean(pending[service.id])}
                            onClick={() => void restoreService(service)}
                          >
                            {pending[service.id] ? <span className="spinner spinner-sm" /> : <RotateCcw size={14} />}
                            Restore
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '16px 18px', borderTop: '1px solid var(--line)' }}>
            <span className="cell-muted">Page {meta.page} of {Math.max(meta.pages, 1)} · {meta.total} services</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-secondary btn-sm" disabled={page <= 1 || loading} onClick={() => setPage((v) => Math.max(1, v - 1))}>Previous</button>
              <button className="btn btn-secondary btn-sm" disabled={page >= meta.pages || loading} onClick={() => setPage((v) => v + 1)}>Next</button>
            </div>
          </div>
        </Card>
      </div>

      {toast ? <Toast {...toast} /> : null}
    </>
  );
}
