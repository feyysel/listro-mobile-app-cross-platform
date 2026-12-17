'use client';

import { KeyRound, Plus, Power, UserPlus, Users } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Card, Empty, SkeletonCard, StatusBadge, Toast } from '@/components/ui';
import { api, asPage, post, qs } from '@/lib/api';
import { useBranchRefresh } from '@/lib/branch';
import { useStoredUser } from '@/lib/session';
import type { Page, Role, SessionUser } from '@/lib/types';

interface EmployeeApiItem {
  id: string;
  employeeCode: string;
  status: string;
  user: {
    id: string;
    firstName: string;
    lastName: string | null;
    email: string;
    phone: string | null;
    role: string;
  };
  branchMemberships: Array<{ branch: { id: string; name: string; code: string } }>;
}

interface BranchOption {
  id: string;
  name: string;
  code: string;
  status: string;
}

interface EmployeeRow {
  id: string;
  userId: string;
  employeeCode: string;
  status: string;
  role: string;
  firstName: string;
  lastName: string | null;
  email: string;
  phone: string | null;
  branches: Array<{ branch: { id: string; name: string; code: string } }>;
}

interface TeamForm {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  password: string;
  role: string;
  employeeCode: string;
  branchIds: string[];
  notes: string;
}

const emptyForm: TeamForm = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  password: '',
  role: 'OPERATOR',
  employeeCode: '',
  branchIds: [],
  notes: '',
};

function toRow(employee: EmployeeApiItem): EmployeeRow {
  return {
    id: employee.id,
    userId: employee.user.id,
    employeeCode: employee.employeeCode,
    status: employee.status,
    role: employee.user.role,
    firstName: employee.user.firstName,
    lastName: employee.user.lastName,
    email: employee.user.email,
    phone: employee.user.phone,
    branches: employee.branchMemberships,
  };
}

export default function TeamPage() {
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, pages: 1 });
  const [page, setPage] = useState(1);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<TeamForm>(emptyForm);
  const user = useStoredUser<SessionUser>();
  const role = user?.role as Role | undefined;

  const notify = useCallback((message: string, error?: boolean) => {
    setToast({ message, error });
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  const availableBranches = useMemo(() => {
    if (role === 'ADMIN') return branches;
    const scope = user?.branchIds ?? [];
    return branches.filter((branch) => scope.includes(branch.id));
  }, [branches, role, user?.branchIds]);

  const roles = useMemo(
    () => (role === 'ADMIN' ? ['MANAGER', 'OPERATOR', 'DELIVERY'] : ['OPERATOR', 'DELIVERY']),
    [role],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [employeeResult, branchResult] = await Promise.all([
        api<any>(`/employees${qs({ page, limit: 10 })}`),
        api<any>(`/branches${qs({ page: 1, limit: 100 })}`),
      ]);
      const empPage = asPage<EmployeeApiItem>(employeeResult, page, 10);
      setEmployees(empPage.items.map(toRow));
      setMeta(empPage.meta);
      setBranches(asPage<BranchOption>(branchResult, 1, 100).items);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to load team', true);
    } finally {
      setLoading(false);
    }
  }, [notify, page]);

  useEffect(() => {
    void load();
  }, [load]);

  useBranchRefresh(() => {
    void load();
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
    const defaultBranchIds = availableBranches.length === 1 ? [availableBranches[0].id] : [];
    setForm({
      ...emptyForm,
      role: roles[0] ?? 'OPERATOR',
      branchIds: defaultBranchIds,
    });
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setForm(emptyForm);
  }

  function toggleBranch(branchId: string) {
    setForm((current) => ({
      ...current,
      branchIds: current.branchIds.includes(branchId)
        ? current.branchIds.filter((id) => id !== branchId)
        : [...current.branchIds, branchId],
    }));
  }

  async function createEmployee(event: React.FormEvent) {
    event.preventDefault();
    if (form.branchIds.length === 0) {
      notify('Select at least one branch for the account', true);
      return;
    }
    if (form.employeeCode.trim().length < 2) {
      notify('Employee code must be at least 2 characters', true);
      return;
    }
    if (form.password.length < 8) {
      notify('Password must be at least 8 characters', true);
      return;
    }

    setSaving(true);
    try {
      await post('/employees', {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim() || null,
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        password: form.password,
        role: form.role,
        employeeCode: form.employeeCode.trim(),
        branchIds: form.branchIds,
        notes: form.notes.trim() || null,
      });
      notify(`${form.firstName.trim()} can now sign in`);
      closeForm();
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to create account', true);
    } finally {
      setSaving(false);
    }
  }

  function canManage(employee: EmployeeRow) {
    if (!user) return false;
    if (role === 'ADMIN') return true;
    if (role !== 'MANAGER') return false;
    if (employee.role === 'ADMIN') return false;
    if (employee.role === 'MANAGER') return employee.userId === user.id;
    return employee.role === 'OPERATOR' || employee.role === 'DELIVERY';
  }

  async function toggleStatus(employee: EmployeeRow) {
    if (pending[employee.id]) return;
    const next = employee.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    markPending(employee.id, true);
    try {
      await api(`/employees/${employee.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next, userStatus: next }),
      });
      notify(
        next === 'ACTIVE'
          ? `${employee.firstName} can sign in again`
          : `${employee.firstName} can no longer sign in`,
      );
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to update account', true);
    } finally {
      markPending(employee.id, false);
    }
  }

  async function resetPassword(employee: EmployeeRow) {
    if (pending[employee.id]) return;
    const password = window.prompt(
      `New password for ${employee.firstName} ${employee.lastName ?? ''}`.trim(),
    );
    if (password === null) return;
    if (password.length < 8) {
      notify('Password must be at least 8 characters', true);
      return;
    }
    if (!window.confirm(`Reset the password for ${employee.firstName}? Their other sessions will be signed out.`)) {
      return;
    }
    markPending(employee.id, true);
    try {
      await api(`/employees/${employee.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ password }),
      });
      notify(`Password reset for ${employee.firstName}`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to reset password', true);
    } finally {
      markPending(employee.id, false);
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <div className="eyebrow">People</div>
          <h1 className="title">Team</h1>
          <p className="subtitle">Create branch accounts, activate access and reset passwords.</p>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>
          <Plus size={16} /> New team member
        </button>
      </div>

      {showForm ? (
        <Card
          title="Create team account"
          subtitle={
            role === 'ADMIN'
              ? 'Create managers, operators and delivery partners for any branch.'
              : 'Create operator and delivery accounts for your branch.'
          }
          action={
            <button className="link-button" onClick={closeForm} disabled={saving}>
              Cancel
            </button>
          }
        >
          <form onSubmit={createEmployee}>
            <div className="grid three">
              <div className="field">
                <label htmlFor="team-first-name">First name</label>
                <input
                  id="team-first-name"
                  value={form.firstName}
                  onChange={(event) => setForm({ ...form, firstName: event.target.value })}
                  maxLength={80}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="team-last-name">Last name</label>
                <input
                  id="team-last-name"
                  value={form.lastName}
                  onChange={(event) => setForm({ ...form, lastName: event.target.value })}
                  maxLength={80}
                />
              </div>
              <div className="field">
                <label htmlFor="team-code">Employee code</label>
                <input
                  id="team-code"
                  value={form.employeeCode}
                  onChange={(event) => setForm({ ...form, employeeCode: event.target.value })}
                  maxLength={40}
                  placeholder="e.g. OPR-104"
                  required
                />
              </div>
            </div>
            <div className="grid three">
              <div className="field">
                <label htmlFor="team-email">Email</label>
                <input
                  id="team-email"
                  type="email"
                  value={form.email}
                  onChange={(event) => setForm({ ...form, email: event.target.value })}
                  maxLength={180}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="team-phone">Phone</label>
                <input
                  id="team-phone"
                  type="tel"
                  value={form.phone}
                  onChange={(event) => setForm({ ...form, phone: event.target.value })}
                  maxLength={20}
                  placeholder="Optional"
                />
              </div>
              <div className="field">
                <label htmlFor="team-password">Temporary password</label>
                <input
                  id="team-password"
                  type="password"
                  value={form.password}
                  onChange={(event) => setForm({ ...form, password: event.target.value })}
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  required
                />
              </div>
            </div>
            <div className="grid two">
              <div className="field">
                <label htmlFor="team-role">Role</label>
                <select
                  id="team-role"
                  value={form.role}
                  onChange={(event) => setForm({ ...form, role: event.target.value })}
                >
                  {roles.map((value) => (
                    <option key={value} value={value}>
                      {value.charAt(0) + value.slice(1).toLowerCase()}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Branches</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, paddingTop: 6 }}>
                  {availableBranches.length === 0 ? (
                    <span className="cell-muted">No branches available.</span>
                  ) : (
                    availableBranches.map((branch) => (
                      <label
                        key={branch.id}
                        style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13 }}
                      >
                        <input
                          type="checkbox"
                          checked={form.branchIds.includes(branch.id)}
                          onChange={() => toggleBranch(branch.id)}
                        />
                        {branch.name} <span className="cell-muted">({branch.code})</span>
                      </label>
                    ))
                  )}
                </div>
              </div>
            </div>
            <div className="field">
              <label htmlFor="team-notes">Notes</label>
              <textarea
                id="team-notes"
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
              {saving ? 'Creating...' : 'Create account'}
            </button>
          </form>
        </Card>
      ) : null}

      <div className="grid three" style={{ marginTop: showForm ? 18 : 0 }}>
        {loading ? (
          Array.from({ length: 3 }).map((_, index) => <SkeletonCard key={index} lines={4} />)
        ) : employees.length === 0 ? (
          <Card title="No team members" subtitle="Create your first branch account">
            <Empty title="Empty team" message="Employee accounts will appear here." />
          </Card>
        ) : (
          employees.map((employee) => {
            const manageable = canManage(employee);
            const isSelf = employee.userId === user?.id;
            return (
              <Card
                key={employee.id}
                title={`${employee.firstName} ${employee.lastName ?? ''}`}
                subtitle={employee.employeeCode}
                action={<StatusBadge status={employee.status} />}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                  <span className="stat-icon"><Users size={19} /></span>
                  <div>
                    <strong>
                      {employee.role.replaceAll('_', ' ')}
                      {isSelf ? <span className="cell-muted"> (you)</span> : null}
                    </strong>
                    <div className="cell-muted">{employee.email}</div>
                  </div>
                </div>
                <div className="detail-grid">
                  <div className="detail-box"><span>Phone</span><strong>{employee.phone ?? '-'}</strong></div>
                  <div className="detail-box">
                    <span>Branch</span>
                    <strong>
                      {employee.branches.map((membership) => membership.branch.code).join(', ') || '-'}
                    </strong>
                  </div>
                </div>
                {manageable ? (
                  <div className="drawer-actions" style={{ marginTop: 16 }}>
                    {isSelf ? null : (
                      <button
                        className={`btn btn-sm ${employee.status === 'ACTIVE' ? 'btn-danger' : 'btn-primary'}`}
                        disabled={Boolean(pending[employee.id])}
                        onClick={() => void toggleStatus(employee)}
                      >
                        {pending[employee.id] ? <span className="spinner spinner-sm" /> : <Power size={14} />}
                        {employee.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                      </button>
                    )}
                    <button
                      className="btn btn-secondary btn-sm"
                      disabled={Boolean(pending[employee.id])}
                      onClick={() => void resetPassword(employee)}
                    >
                      {pending[employee.id] ? <span className="spinner spinner-sm" /> : <KeyRound size={14} />}
                      Reset password
                    </button>
                  </div>
                ) : null}
              </Card>
            );
          })
        )}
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
