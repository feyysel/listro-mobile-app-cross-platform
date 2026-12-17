'use client';

import { BarChart3, TrendingUp } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { RevenueChart, StatusDonut } from '@/components/Charts';
import { Card, Empty, humanStatus, money, Skeleton, SkeletonBars, SkeletonRows, StatusBadge, Toast } from '@/components/ui';
import { api, asPage, qs } from '@/lib/api';
import { useBranchRefresh } from '@/lib/branch';
import { useI18n } from '@/lib/i18n';
import type { DashboardMetrics } from '@/lib/types';

interface WorkloadRow {
  id: string;
  name: string;
  role: string;
  deliveries: number;
  cleaningTasks: number;
}

export default function ReportsPage() {
  const { t } = useI18n();
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [revenue, setRevenue] = useState<{ byDay: Record<string, number>; total: number; count: number; byMethod: Record<string, number> }>({ byDay: {}, total: 0, count: 0, byMethod: {} });
  const [services, setServices] = useState<Array<{ name: string; orders: number; revenue: number }>>([]);
  const [workload, setWorkload] = useState<WorkloadRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);

  const notify = useCallback((message: string, error?: boolean) => {
    setToast({ message, error });
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  const load = useCallback(() => {
    return Promise.all([
      api<DashboardMetrics>('/reports/dashboard'),
      api<{ byDay: Record<string, number>; total: number; count: number; byMethod: Record<string, number> }>('/reports/revenue'),
      api<Array<{ name: string; orders: number; revenue: number }>>('/reports/services'),
      api<WorkloadRow[]>('/reports/workload'),
    ])
      .then(([metricData, revenueData, serviceData, workloadData]) => {
        setMetrics(metricData);
        setRevenue(revenueData);
        setServices(serviceData);
        setWorkload(asPage<WorkloadRow>(workloadData, 1, 20).items);
      })
      .catch((error) => notify(error instanceof Error ? error.message : t('Unable to load reports'), true))
      .finally(() => setLoading(false));
  }, [notify, t]);

  useEffect(() => {
    void load();
  }, [load]);

  useBranchRefresh(() => {
    setLoading(true);
    void load();
  });

  return (
    <>
      <div className="page-header">
        <div>
          <div className="eyebrow">{t('Insights')}</div>
          <h1 className="title">{t('Reports')}</h1>
          <p className="subtitle">{t('Revenue, demand and team performance in one place.')}</p>
        </div>
      </div>

      <div className="stat-grid">
        <Card title={t('Gross collections')} subtitle={t('Completed payments')}>
          {loading ? <Skeleton width="70%" height={28} /> : <div className="stat-value" style={{ color: 'var(--green)' }}>{money(revenue.total)}</div>}
        </Card>
        <Card title={t('Transactions')} subtitle={t('Verified payments')}>
          {loading ? <Skeleton width="40%" height={28} /> : <div className="stat-value">{revenue.count}</div>}
        </Card>
        <Card title={t('Orders delivered')} subtitle={t('Fulfilled successfully')}>
          {loading ? <Skeleton width="45%" height={28} /> : <div className="stat-value">{metrics?.orderCounts.DELIVERED ?? 0}</div>}
        </Card>
        <Card title={t('Failed deliveries')} subtitle={t('Needs attention')}>
          {loading ? <Skeleton width="35%" height={28} /> : <div className="stat-value" style={{ color: 'var(--rose)' }}>{metrics?.failedDeliveries ?? 0}</div>}
        </Card>
      </div>

      <div className="grid two" style={{ marginBottom: 18 }}>
        <Card title={t('Revenue trend')} subtitle={t('Daily completed payments')} action={loading ? <Skeleton width={90} height={22} radius={999} /> : <span className="badge green"><TrendingUp size={12} /> {money(revenue.total)}</span>}>
          {loading ? <SkeletonBars height={200} /> : <RevenueChart byDay={revenue.byDay} />}
        </Card>
        <Card title={t('Order status')} subtitle={t('Current book distribution')}>
          {loading ? <SkeletonBars height={200} /> : <StatusDonut counts={metrics?.orderCounts ?? {}} />}
        </Card>
      </div>

      <div className="grid two">
        <Card title={t('Service performance')} subtitle={t('Demand and revenue by service')} bodyClassName="table-wrap">
          {loading ? (
            <table>
              <thead><tr><th>{t('Service')}</th><th className="cell-right">{t('Orders')}</th><th className="cell-right">{t('Revenue')}</th></tr></thead>
              <SkeletonRows rows={5} columns={3} />
            </table>
          ) : services.length === 0 ? (
            <Empty title={t('No services yet')} message={t('Service performance appears after orders.')} />
          ) : (
            <table>
              <thead><tr><th>{t('Service')}</th><th className="cell-right">{t('Orders')}</th><th className="cell-right">{t('Revenue')}</th></tr></thead>
              <tbody>
                {services.map((service) => (
                  <tr key={service.name}>
                    <td className="cell-strong">{service.name}</td>
                    <td className="cell-right">{service.orders}</td>
                    <td className="cell-right cell-strong">{money(service.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card title={t('Team workload')} subtitle={t('Completed work by employee')} bodyClassName="table-wrap">
          {loading ? (
            <table>
              <thead><tr><th>{t('Employee')}</th><th>{t('Role')}</th><th className="cell-right">{t('Deliveries')}</th><th className="cell-right">{t('Cleaning')}</th></tr></thead>
              <SkeletonRows rows={5} columns={4} />
            </table>
          ) : workload.length === 0 ? (
            <Empty title={t('No completed work yet')} message={t('Workload appears as tasks are finished.')} />
          ) : (
            <table>
              <thead><tr><th>{t('Employee')}</th><th>{t('Role')}</th><th className="cell-right">{t('Deliveries')}</th><th className="cell-right">{t('Cleaning')}</th></tr></thead>
              <tbody>
                {workload.map((row) => (
                  <tr key={row.id}>
                    <td className="cell-strong">{row.name}</td>
                    <td><StatusBadge status={row.role} /></td>
                    <td className="cell-right">{row.deliveries}</td>
                    <td className="cell-right">{row.cleaningTasks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>

      <div style={{ marginTop: 18 }}>
        <Card title={t('Payment methods')} subtitle={t('Collected value by method')}>
          {loading ? (
            <div className="grid three">
              {Array.from({ length: 3 }).map((_, index) => (
                <div className="detail-box" key={index}>
                  <Skeleton width="55%" height={11} />
                  <div style={{ marginTop: 8 }}><Skeleton width="70%" height={16} /></div>
                </div>
              ))}
            </div>
          ) : Object.keys(revenue.byMethod).length === 0 ? (
            <Empty title={t('No completed payments')} message={t('Collected value appears by payment method.')} />
          ) : (
            <div className="grid three">
              {Object.entries(revenue.byMethod).map(([method, amount]) => (
                <div className="detail-box" key={method}>
                  <span>{humanStatus(method)}</span>
                  <strong>{money(amount)}</strong>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
      {toast ? <Toast {...toast} /> : null}
    </>
  );
}
