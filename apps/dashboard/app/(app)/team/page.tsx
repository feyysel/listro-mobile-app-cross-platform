'use client';

import { KeyRound, Power, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Card, Empty, SkeletonCard, StatusBadge, Toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useStoredUser } from '@/lib/session';
import type { Role, SessionUser } from '@/lib/types';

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
  branchMemberships: Array<{ branch: { name: string; code: string } }>;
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
  branches: Array<{ branch: { name: string; code: string } }>;
}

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
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);
  const user = useStoredUser<SessionUser>();
  const role = user?.role as Role | undefined;

  const notify = useCallback((message: string, error?: boolean) => {
    setToast({ message, error });
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  const load = useCallback(async () => {
    try {
      const result = await api<{ items: EmployeeApiItem[] }>('/employees?limit=100');
      setEmployees(result.items.map(toRow));
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to load team', true);
    } finally {
      setLoading(false);
    }
  }, [notify]);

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
          <p className="subtitle">Activate accounts, reset passwords and keep your branch running.</p>
        </div>
      </div>

      <div className="grid three">
        {loading ? (
          Array.from({ length: 3 }).map((_, index) => <SkeletonCard key={index} lines={4} />)
        ) : employees.length === 0 ? (
          <Card title="No team members" subtitle="Add employees from the API"><Empty title="Empty team" message="Employee accounts will appear here." /></Card>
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
                  <div className="detail-box"><span>Phone</span><strong>{employee.phone ?? '—'}</strong></div>
                  <div className="detail-box"><span>Branch</span><strong>{employee.branches[0]?.branch.code ?? '—'}</strong></div>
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
      {toast ? <Toast {...toast} /> : null}
    </>
  );
}
