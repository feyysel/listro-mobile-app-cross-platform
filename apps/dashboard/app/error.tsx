'use client';

import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useI18n } from '@/lib/i18n';

export default function ErrorBoundary({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useI18n();
  return (
    <div
      className="page"
      style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}
    >
      <section
        className="card"
        style={{ maxWidth: 520, width: '100%', textAlign: 'center' }}
      >
        <div className="card-body" style={{ padding: 32 }}>
          <div
            className="empty-icon"
            style={{ margin: '0 auto 16px', color: 'var(--rose)' }}
          >
            <AlertTriangle size={24} />
          </div>
          <h1 className="title" style={{ fontSize: 24, marginBottom: 8 }}>
            {t('Something went wrong')}
          </h1>
          <p className="subtitle" style={{ marginBottom: 20 }}>
            {t('Check your internet connection and try again. If the problem continues, refresh the page.')}
          </p>
          <button className="btn btn-primary" onClick={reset}>
            <RefreshCw size={16} /> {t('Try again')}
          </button>
        </div>
      </section>
    </div>
  );
}
