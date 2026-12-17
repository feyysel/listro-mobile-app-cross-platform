'use client';

import {
  ArrowRight,
  Droplets,
  Eye,
  EyeOff,
  LoaderCircle,
  Moon,
  ShieldCheck,
  Sun,
  Truck,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ConnectionIndicator } from '@/components/ConnectionIndicator';
import { api, ApiError, getToken, setSession } from '@/lib/api';
import { clearSelectedBranch } from '@/lib/branch';
import { DOCS_URL } from '@/lib/config';
import { useI18n } from '@/lib/i18n';
import { readThemePreference, themeIsDark, toggleTheme } from '@/lib/theme';

interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: Record<string, unknown>;
}

const showDemo = process.env.NEXT_PUBLIC_ENABLE_DEMO === 'true';

const demoAccounts = [
  { role: 'Administrator', email: 'admin@listro.test', password: 'Admin@12345' },
  { role: 'Manager', email: 'manager@listro.test', password: 'Manager@123' },
  { role: 'Operator', email: 'operator@listro.test', password: 'Operator@123' },
  { role: 'Delivery', email: 'delivery@listro.test', password: 'Delivery@123' },
  { role: 'Customer', email: 'customer@listro.test', password: 'Customer@123' },
];

export default function LoginPage() {
  const { t } = useI18n();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(themeIsDark(readThemePreference()));
    if (getToken()) router.replace('/dashboard');
  }, [router]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const result = await api<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      clearSelectedBranch();
      setSession(result.accessToken, result.user, result.refreshToken);
      router.replace('/dashboard');
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : t('Unable to reach the API. Make sure it is running on port 3000.'),
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <button
        type="button"
        className="icon-button theme-floating"
        onClick={() => setDark(toggleTheme())}
        aria-label={dark ? t('Switch to light mode') : t('Switch to dark mode')}
        aria-pressed={dark}
      >
        {dark ? <Sun size={18} /> : <Moon size={18} />}
      </button>
      <ConnectionIndicator className="connection-floating" />
      <section className="login-side">
        <div className="brand">
          <div className="brand-mark">
            <Image src="/listro-icon.png" alt="Listro" width={40} height={40} priority />
          </div>
          <div>
            <div className="brand-name">Listro</div>
            <div className="brand-sub">{t('Shoe care OS')}</div>
          </div>
        </div>

        <div className="login-hero">
          <h1>{t('Every pair, perfectly cared for.')}</h1>
          <p>
            {t('One calm workspace for orders, pickup routes, cleaning benches, payments and customer updates — built for teams who care about the details.')}
          </p>
          <div className="login-feature">
            <span><ShieldCheck size={18} /></span>
            {t('Role-aware workflows with server-side authorization')}
          </div>
          <div className="login-feature">
            <span><Droplets size={18} /></span>
            {t('Live cleaning status from pickup to final polish')}
          </div>
          <div className="login-feature">
            <span><Truck size={18} /></span>
            {t('Pickup and return visibility for every order')}
          </div>
        </div>

        <div className="login-quote">
          {t('Designed for modern cleaning centers · Dire Dawa · ETB')}
        </div>
      </section>

      <section className="login-panel">
        <div className="login-form-wrap">
          <h2>{t('Welcome back')}</h2>
          <p>{t('Sign in to your Listro operations workspace.')}</p>

          <form className="login-form" onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="email">{t('Email address')}</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="password">{t('Password')}</label>
              <div style={{ position: 'relative' }}>
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  style={{ paddingRight: 44 }}
                  required
                />
                <button
                  type="button"
                  className="icon-button"
                  style={{ position: 'absolute', right: 4, top: 4, width: 36, height: 36, border: 0 }}
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? t('Hide password') : t('Show password')}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>
            <button className="btn btn-primary" type="submit" disabled={loading}>
              {loading ? <LoaderCircle size={17} className="spin" /> : null}
              {loading ? t('Signing in…') : t('Sign in')}
              {!loading ? <ArrowRight size={17} /> : null}
            </button>
            {error ? <div className="error-text">{error}</div> : null}
          </form>

          {showDemo ? (
            <>
              <div className="demo-heading">{t('Quick demo access')}</div>
              <div className="demo-grid">
                {demoAccounts.map((account) => (
                  <button
                    key={account.email}
                    type="button"
                    className="demo-button"
                    onClick={() => {
                      setEmail(account.email);
                      setPassword(account.password);
                      setError('');
                    }}
                  >
                    <strong>{t(account.role)}</strong>
                    <span>{account.email}</span>
                  </button>
                ))}
              </div>
            </>
          ) : null}
          <p style={{ marginTop: 20, fontSize: 12, color: '#98a1b2' }}>
            {t('API docs are available at')}{' '}
            <Link href={DOCS_URL} style={{ color: '#5b5bd6' }}>
              {DOCS_URL.replace(/^https?:\/\//, '')}
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
