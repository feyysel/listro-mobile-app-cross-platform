'use client';

import { ArrowRight, Eye, EyeOff, LoaderCircle, Moon, Sun } from 'lucide-react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ConnectionIndicator } from '@/components/ConnectionIndicator';
import { api, ApiError, getToken, setSession } from '@/lib/api';
import { clearSelectedBranch } from '@/lib/branch';
import { useI18n } from '@/lib/i18n';
import { readThemePreference, themeIsDark, toggleTheme } from '@/lib/theme';

interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: Record<string, unknown>;
}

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
      setError(caught instanceof ApiError ? caught.message : t('Unable to sign in. Please try again.'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <div className="login-bg" aria-hidden="true">
        <span className="login-orb login-orb-a" />
        <span className="login-orb login-orb-b" />
        <span className="login-orb login-orb-c" />
        <span className="login-grid" />
      </div>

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

      <section className="login-center">
        <div className="login-card">
          <div className="login-brand">
            <div className="login-brand-mark">
              <Image src="/listro-icon.png" alt="Listro" width={44} height={44} priority />
            </div>
            <p className="login-brand-name">Listro</p>
            <p className="login-brand-sub">{t('Operations workspace')}</p>
          </div>

          <div className="login-card-head">
            <h1>{t('Sign in')}</h1>
            <p>{t('Use your work account to continue.')}</p>
          </div>

          <form className="login-form" onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="email">{t('Email address')}</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@company.com"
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
                  placeholder="••••••••"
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

            {error ? <div className="error-text">{error}</div> : null}

            <button className="btn btn-primary login-submit" type="submit" disabled={loading}>
              {loading ? <LoaderCircle size={17} className="spin" /> : null}
              {loading ? t('Signing in...') : t('Sign in')}
              {!loading ? <ArrowRight size={17} /> : null}
            </button>
          </form>

          <div className="login-copy">
            <span>© {new Date().getFullYear()} Listro</span>
            <span>{t('Powered by')} BFORA CREATIVE</span>
          </div>
        </div>
      </section>
    </main>
  );
}
