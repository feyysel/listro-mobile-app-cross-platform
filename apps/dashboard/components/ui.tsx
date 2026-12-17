'use client';

import { AlertCircle, CheckCircle2, Inbox } from 'lucide-react';
import {
  enumLabel,
  formatDateTime,
  getCurrentLanguage,
  useI18n,
} from '@/lib/i18n';

const statusTone: Record<string, string> = {
  PLACED: 'blue',
  CONFIRMED: 'purple',
  DELIVERY_ASSIGNED: 'blue',
  PICKUP_IN_PROGRESS: 'amber',
  RECEIVED_AT_CENTER: 'teal',
  WASHING_IN_PROGRESS: 'purple',
  WASHING_COMPLETED: 'teal',
  READY_FOR_DELIVERY: 'green',
  OUT_FOR_DELIVERY: 'amber',
  DELIVERED: 'green',
  CANCELLED: 'rose',
  REJECTED: 'rose',
  PENDING: 'amber',
  ASSIGNED: 'blue',
  IN_PROGRESS: 'purple',
  COMPLETED: 'green',
  FAILED: 'rose',
  CASH: 'teal',
  TELEBIRR: 'blue',
  CBE_BIRR: 'blue',
  BANK_TRANSFER: 'purple',
  CARD: 'purple',
  PAID: 'green',
};

export function humanStatus(status: string): string {
  return enumLabel(status, getCurrentLanguage());
}

export function StatusBadge({ status }: { status: string }) {
  const { lang } = useI18n();
  return <span className={`badge ${statusTone[status] ?? ''}`}>{enumLabel(status, lang)}</span>;
}

export function money(value: string | number, currency = 'ETB'): string {
  const lang = getCurrentLanguage();
  const formatted = Number(value).toLocaleString(lang === 'am' ? 'am-ET' : 'en-ET', {
    maximumFractionDigits: 2,
  });
  if (lang === 'am' && currency === 'ETB') return `ብር ${formatted}`;
  return `${currency} ${formatted}`;
}

export function dateTime(value: string | null | undefined): string {
  return formatDateTime(value, getCurrentLanguage());
}

export function initials(first: string | null | undefined, last: string | null | undefined): string {
  return `${first?.[0] ?? ''}${last?.[0] ?? ''}`.toUpperCase() || '?';
}

export function Skeleton({
  width = '100%',
  height = 14,
  radius = 8,
  className = '',
  style,
}: {
  width?: string | number;
  height?: string | number;
  radius?: string | number;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <span
      aria-hidden
      className={`skeleton ${className}`.trim()}
      style={{ width, height, borderRadius: radius, ...style }}
    />
  );
}

export function SkeletonStatCard() {
  return (
    <div className="stat-card" aria-hidden>
      <div className="stat-top">
        <Skeleton width={40} height={40} radius={12} />
      </div>
      <Skeleton width="55%" height={12} />
      <div style={{ marginTop: 10 }}>
        <Skeleton width="70%" height={26} />
      </div>
      <div style={{ marginTop: 10 }}>
        <Skeleton width="45%" height={10} />
      </div>
    </div>
  );
}

export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <section className="card" aria-hidden>
      <div className="card-header">
        <div style={{ flex: 1 }}>
          <Skeleton width="55%" height={16} />
          <div style={{ marginTop: 8 }}>
            <Skeleton width="35%" height={11} />
          </div>
        </div>
        <Skeleton width={64} height={22} radius={999} />
      </div>
      <div className="card-body">
        <div style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
          <Skeleton width={40} height={40} radius={12} />
          <div style={{ flex: 1 }}>
            <Skeleton width="60%" height={12} />
            <div style={{ marginTop: 8 }}>
              <Skeleton width="80%" height={10} />
            </div>
          </div>
        </div>
        {Array.from({ length: lines }).map((_, index) => (
          <div key={index} style={{ marginTop: index === 0 ? 0 : 10 }}>
            <Skeleton width={index % 2 === 0 ? '90%' : '70%'} height={10} />
          </div>
        ))}
      </div>
    </section>
  );
}

export function SkeletonRows({ rows = 5, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <tbody aria-hidden>
      {Array.from({ length: rows }).map((_, row) => (
        <tr key={row}>
          {Array.from({ length: columns }).map((__, column) => (
            <td key={column}>
              <Skeleton
                width={column === 0 ? '70%' : column === columns - 1 ? '45%' : '60%'}
                height={12}
              />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );
}

export function SkeletonList({ rows = 4 }: { rows?: number }) {
  return (
    <div className="live-order-list" aria-hidden>
      {Array.from({ length: rows }).map((_, index) => (
        <div className="live-order-row" key={index}>
          <div className="live-order-main" style={{ flex: 1 }}>
            <Skeleton width={110} height={13} />
            <div style={{ marginTop: 8 }}>
              <Skeleton width={220} height={10} />
            </div>
          </div>
          <Skeleton width={76} height={22} radius={999} />
          <Skeleton width={84} height={13} />
        </div>
      ))}
    </div>
  );
}

export function SkeletonBars({ bars = 7, height = 180 }: { bars?: number; height?: number }) {
  return (
    <div
      aria-hidden
      style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height, padding: '8px 4px' }}
    >
      {Array.from({ length: bars }).map((_, index) => (
        <Skeleton
          key={index}
          width="100%"
          height={`${30 + ((index * 17) % 60)}%`}
          radius={8}
        />
      ))}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = '',
  loading = false,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon: React.ReactNode;
  tone?: string;
  loading?: boolean;
}) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <div className={`stat-icon ${tone}`}>{icon}</div>
      </div>
      <div className="stat-label">{label}</div>
      {loading ? (
        <div style={{ marginTop: 10 }}>
          <Skeleton width="70%" height={28} />
        </div>
      ) : (
        <div className="stat-value">{value}</div>
      )}
      {hint ? (
        loading ? (
          <div style={{ marginTop: 10 }}>
            <Skeleton width="50%" height={10} />
          </div>
        ) : (
          <div className="stat-delta muted">{hint}</div>
        )
      ) : null}
    </div>
  );
}

export function Card({
  title,
  subtitle,
  action,
  children,
  bodyClassName = '',
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  bodyClassName?: string;
}) {
  return (
    <section className="card">
      <div className="card-header">
        <div>
          <div className="card-title">{title}</div>
          {subtitle ? <div className="card-subtitle">{subtitle}</div> : null}
        </div>
        {action}
      </div>
      <div className={`card-body ${bodyClassName}`.trim()}>{children}</div>
    </section>
  );
}

export function Loader({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div className="loader">
      <div>
        <div className="spinner" />
        {label ?? t('Loading…')}
      </div>
    </div>
  );
}

export function Empty({ title, message }: { title: string; message: string }) {
  return (
    <div className="empty">
      <div className="empty-icon"><Inbox size={24} /></div>
      <strong>{title}</strong>
      <span>{message}</span>
    </div>
  );
}

export function Toast({ message, error }: { message: string; error?: boolean }) {
  return (
    <div className={`toast${error ? ' error' : ''}`}>
      {error ? <AlertCircle size={17} /> : <CheckCircle2 size={17} />}
      {message}
    </div>
  );
}
