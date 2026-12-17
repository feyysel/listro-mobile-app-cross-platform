'use client';

import { CheckCircle2, Droplets, Play, Search, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Card, Empty, Skeleton, SkeletonRows, StatusBadge, Toast, dateTime } from '@/components/ui';
import { api, asPage, patch, post, qs } from '@/lib/api';
import { useBranchRefresh } from '@/lib/branch';
import { useLiveRefresh } from '@/lib/realtime';
import { useStoredUser } from '@/lib/session';
import type { Page, Role, SessionUser, WashingTask } from '@/lib/types';

const tabs = ['ALL', 'PENDING', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED'];

export default function WashingPage() {
  const [tasks, setTasks] = useState<WashingTask[]>([]);
  const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, pages: 1 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('ALL');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);
  const [operators, setOperators] = useState<Array<{ id: string; name: string }>>([]);
  const [assignments, setAssignments] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const user = useStoredUser<SessionUser>();
  const role = user?.role as Role | undefined;
  const isManager = role === 'MANAGER' || role === 'ADMIN';

  const notify = useCallback((message: string, error?: boolean) => {
    setToast({ message, error });
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  const refresh = useCallback(
    async (initial = false) => {
      if (initial) setLoading(true);
      try {
        const path = isManager ? '/washing-tasks/center' : '/washing-tasks/my';
        const query = qs({ page, limit: 10, status: status === 'ALL' ? undefined : status });
        const result = await api<Page<WashingTask> | WashingTask[]>(`${path}${query}`);
        const next = asPage<WashingTask>(result, page, 10);
        setTasks(next.items);
        setMeta(next.meta);
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Unable to load cleaning tasks', true);
      } finally {
        if (initial) setLoading(false);
      }
    },
    [isManager, notify, page, status],
  );

  useEffect(() => {
    void refresh(true);
    if (isManager) {
      api<{ items: Array<{ id: string; user: { firstName: string; lastName: string | null } }> }>(
        '/employees?role=OPERATOR&limit=100',
      )
        .then((result) =>
          setOperators(
            result.items.map((employee) => ({
              id: employee.id,
              name: `${employee.user.firstName} ${employee.user.lastName ?? ''}`.trim(),
            })),
          ),
        )
        .catch(() => setOperators([]));
    }
  }, [refresh, isManager]);

  useLiveRefresh(() => refresh());
  useBranchRefresh(() => {
    void refresh(true);
  });

  function markPending(taskId: string, value: boolean) {
    setPending((current) => {
      const next = { ...current };
      if (value) next[taskId] = true;
      else delete next[taskId];
      return next;
    });
  }

  async function update(taskId: string, nextStatus: string, message: string) {
    if (pending[taskId]) return;
    markPending(taskId, true);
    try {
      await patch(`/washing-tasks/${taskId}/status`, { status: nextStatus });
      setTasks((current) =>
        current.map((task) => (task.id === taskId ? { ...task, status: nextStatus } : task)),
      );
      notify(message);
      await refresh();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Update failed', true);
    } finally {
      markPending(taskId, false);
    }
  }

  async function assign(taskId: string) {
    const operatorId = assignments[taskId];
    if (!operatorId || pending[taskId]) return;
    markPending(taskId, true);
    try {
      await post(`/washing-tasks/${taskId}/assign`, { operatorId });
      notify('Task assigned');
      await refresh();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Assignment failed', true);
    } finally {
      markPending(taskId, false);
    }
  }

  const query = search.trim().toLowerCase();
  const visible = tasks
    .filter((task) => status === 'ALL' || task.status === status)
    .filter((task) => {
      if (!query) return true;
      const customer = task.order.customer?.user
        ? `${task.order.customer.user.firstName} ${task.order.customer.user.lastName ?? ''}`.trim()
        : '';
      const operator = task.operator?.user
        ? `${task.operator.user.firstName} ${task.operator.user.lastName ?? ''}`.trim()
        : '';
      return [
        task.order.bookingCode,
        task.orderItem.serviceName,
        task.orderItem.shoeBrand ?? '',
        task.orderItem.shoeCategory,
        customer,
        operator,
        task.status,
        task.instructions ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  const completed = tasks.filter((task) => task.status === 'COMPLETED').length;
  const active = tasks.filter((task) => task.status === 'IN_PROGRESS').length;

  return (
    <>
      <div className="page-header">
        <div>
          <div className="eyebrow">Cleaning floor</div>
          <h1 className="title">Washing bench</h1>
          <p className="subtitle">Assign, start and finish shoe care tasks with a complete audit trail.</p>
        </div>
      </div>

      <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        <Card title="Queued" subtitle="Waiting for an operator">
          {loading ? (
            <Skeleton width="35%" height={28} />
          ) : (
            <div className="stat-value">{tasks.filter((task) => task.status === 'PENDING').length}</div>
          )}
        </Card>
        <Card title="In progress" subtitle="Currently on the bench">
          {loading ? (
            <Skeleton width="35%" height={28} />
          ) : (
            <div className="stat-value" style={{ color: 'var(--brand)' }}>{active}</div>
          )}
        </Card>
        <Card title="Completed" subtitle="Ready for quality check">
          {loading ? (
            <Skeleton width="35%" height={28} />
          ) : (
            <div className="stat-value" style={{ color: 'var(--green)' }}>{completed}</div>
          )}
        </Card>
      </div>

      <div className="filters">
        <div className="tabs">
          {tabs.map((tab) => (
            <button key={tab} className={`tab${status === tab ? ' active' : ''}`} onClick={() => { setStatus(tab); setPage(1); }}>
              {tab === 'ALL' ? 'All tasks' : tab.replaceAll('_', ' ')}
            </button>
          ))}
        </div>
        <div className="search" style={{ width: 300 }}>
          <Search size={16} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Booking, shoe, customer or operator"
            aria-label="Search cleaning queue"
          />
        </div>
      </div>

      <Card title="Cleaning queue" subtitle={isManager ? 'All tasks in your branch scope' : 'Tasks assigned to you'} bodyClassName="table-wrap">
        {loading ? (
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Shoe</th>
                <th>Customer</th>
                <th>Operator</th>
                <th>Status</th>
                <th className="cell-right">Created</th>
                <th className="cell-right">Action</th>
              </tr>
            </thead>
            <SkeletonRows rows={7} columns={7} />
          </table>
        ) : visible.length === 0 ? (
          <Empty
            title="Queue is clear"
            message={query ? `No cleaning tasks match "${search.trim()}".` : 'No cleaning tasks match this filter.'}
          />
        ) : (
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Shoe</th>
                <th>Customer</th>
                <th>Operator</th>
                <th>Status</th>
                <th className="cell-right">Created</th>
                <th className="cell-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((task) => (
                <tr key={task.id}>
                  <td className="cell-strong">{task.order.bookingCode}</td>
                  <td>
                    <div className="cell-strong">{task.orderItem.serviceName}</div>
                    <div className="cell-muted">{task.orderItem.shoeBrand ?? 'Unbranded'} · {task.orderItem.shoeCategory}</div>
                  </td>
                  <td>{task.order.customer?.user ? `${task.order.customer.user.firstName} ${task.order.customer.user.lastName ?? ''}`.trim() : '—'}</td>
                  <td className="cell-muted">
                    {task.operator?.user ? `${task.operator.user.firstName} ${task.operator.user.lastName ?? ''}`.trim() : 'Unassigned'}
                  </td>
                  <td><StatusBadge status={task.status} /></td>
                  <td className="cell-right cell-muted">{dateTime(task.createdAt)}</td>
                  <td className="cell-right">
                    <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                      {isManager && !task.operator ? (
                        task.order.status === 'RECEIVED_AT_CENTER' ? (
                          <>
                            <select
                              className="filter-input"
                              style={{ minWidth: 140, padding: '7px 9px' }}
                              value={assignments[task.id] ?? ''}
                              onChange={(event) => setAssignments((current) => ({ ...current, [task.id]: event.target.value }))}
                            >
                              <option value="">Operator</option>
                              {operators.map((operator) => (
                                <option key={operator.id} value={operator.id}>{operator.name}</option>
                              ))}
                            </select>
                            <button
                              className="btn btn-secondary btn-sm"
                              disabled={!assignments[task.id] || Boolean(pending[task.id])}
                              onClick={() => void assign(task.id)}
                            >
                              {pending[task.id] ? <span className="spinner spinner-sm" /> : null}
                              Assign
                            </button>
                          </>
                        ) : (
                          <span className="cell-muted" style={{ fontSize: 12 }}>
                            Waiting for center handoff
                          </span>
                        )
                      ) : null}
                      {task.operator && ['PENDING', 'ASSIGNED'].includes(task.status) ? (
                        <button
                          className="btn btn-primary btn-sm"
                          disabled={Boolean(pending[task.id])}
                          onClick={() => void update(task.id, 'IN_PROGRESS', 'Task started')}
                        >
                          {pending[task.id] ? <span className="spinner spinner-sm" /> : <Play size={14} />}
                          Start
                        </button>
                      ) : null}
                      {task.status === 'IN_PROGRESS' ? (
                        <button
                          className="btn btn-primary btn-sm"
                          disabled={Boolean(pending[task.id])}
                          onClick={() => void update(task.id, 'COMPLETED', 'Task completed')}
                        >
                          {pending[task.id] ? <span className="spinner spinner-sm" /> : <CheckCircle2 size={14} />}
                          Finish
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 14 }}>
        <span className="cell-muted">Page {meta.page} of {Math.max(meta.pages, 1)} · {meta.total} tasks</span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-secondary btn-sm" disabled={page <= 1 || loading} onClick={() => setPage((v) => Math.max(1, v - 1))}>Previous</button>
          <button className="btn btn-secondary btn-sm" disabled={page >= meta.pages || loading} onClick={() => setPage((v) => v + 1)}>Next</button>
        </div>
      </div>
      {toast ? <Toast {...toast} /> : null}
    </>
  );
}
