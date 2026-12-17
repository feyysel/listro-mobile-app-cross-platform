'use client';

import { Languages, LogOut, Mail, MessageSquare, Phone, Save, Server, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Card, Skeleton, Toast } from '@/components/ui';
import { api, logout, patch } from '@/lib/api';
import { API_BASE } from '@/lib/config';
import { enumLabel, LANGUAGES, useI18n } from '@/lib/i18n';
import { detachPushFromAccount } from '@/lib/push';
import { useStoredUser } from '@/lib/session';
import type { SessionUser, SupportContact } from '@/lib/types';

export default function SettingsPage() {
  const router = useRouter();
  const user = useStoredUser<SessionUser>();
  const apiBase = API_BASE;
  const isAdmin = user?.role === 'ADMIN';
  const { lang, setLang, t } = useI18n();

  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [verificationNote, setVerificationNote] = useState('');
  const [loadingContact, setLoadingContact] = useState(true);
  const [savingContact, setSavingContact] = useState(false);
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);

  const notify = useCallback((message: string, error?: boolean) => {
    setToast({ message, error });
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    let active = true;
    api<SupportContact>('/support/contact', {}, { auth: false })
      .then((contact) => {
        if (!active) return;
        setEmail(contact.email);
        setPhone(contact.phone);
        setVerificationNote(contact.verificationNote);
      })
      .catch((error) => {
        if (!active) return;
        notify(error instanceof Error ? error.message : t('Unable to load support contact'), true);
      })
      .finally(() => {
        if (active) setLoadingContact(false);
      });
    return () => {
      active = false;
    };
  }, [notify, t]);

  async function saveSupportContact(event: React.FormEvent) {
    event.preventDefault();
    setSavingContact(true);
    try {
      const contact = await patch<SupportContact>('/settings/support-contact', {
        email: email.trim(),
        phone: phone.trim(),
        verificationNote: verificationNote.trim(),
      });
      setEmail(contact.email);
      setPhone(contact.phone);
      setVerificationNote(contact.verificationNote);
      notify(t('Support contact updated'));
    } catch (error) {
      notify(error instanceof Error ? error.message : t('Unable to save support contact'), true);
    } finally {
      setSavingContact(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <div className="eyebrow">{t('Workspace')}</div>
          <h1 className="title">{t('Settings')}</h1>
          <p className="subtitle">{t('Session, access and integration details.')}</p>
        </div>
      </div>

      <div className="grid two">
        <Card
          title={t('Signed-in profile')}
          subtitle={t('Your active Listro session')}
          action={<StatusBadge status={user?.role ?? 'MEMBER'} />}
        >
          <div className="detail-grid">
            <div className="detail-box"><span>{t('Name')}</span><strong>{user?.firstName ?? '—'} {user?.lastName ?? ''}</strong></div>
            <div className="detail-box"><span>{t('Email')}</span><strong>{user?.email ?? '—'}</strong></div>
            <div className="detail-box"><span>{t('User ID')}</span><strong>{user?.id ?? '—'}</strong></div>
            <div className="detail-box"><span>{t('Customer ID')}</span><strong>{user?.customerId ?? '—'}</strong></div>
          </div>
          <div style={{ marginTop: 18 }}>
            <button
              className="btn btn-danger"
              onClick={() => {
                void detachPushFromAccount()
                  .catch(() => undefined)
                  .finally(() => {
                    void logout().then(() => router.replace('/login'));
                  });
              }}
            >
              <LogOut size={16} /> {t('Sign out')}
            </button>
          </div>
        </Card>

        <div className="grid">
          <Card title={t('API connection')} subtitle={t('Backend used by this dashboard')}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span className="stat-icon teal"><Server size={19} /></span>
              <div>
                <strong>{apiBase}</strong>
                <div className="cell-muted">{t('Swagger docs at /api/docs')}</div>
              </div>
            </div>
          </Card>
          <Card title={t('Security')} subtitle={t('Access model')}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span className="stat-icon"><ShieldCheck size={19} /></span>
              <div>
                <strong>{t('Role-based access enforced server-side')}</strong>
                <div className="cell-muted">{t('JWT access tokens, hashed refresh tokens and audit logs.')}</div>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <div style={{ marginTop: 18 }}>
        <Card
          title={t('Display language')}
          subtitle={t('Choose the language used across the entire dashboard.')}
          action={<span className="badge blue">{t('Current language')}: {lang === 'am' ? 'አማርኛ' : 'English'}</span>}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span className="stat-icon teal"><Languages size={19} /></span>
            <div style={{ flex: 1, minWidth: 220 }}>
              <p className="cell-muted" style={{ margin: 0 }}>
                {t('Language selection is saved on this browser and applies immediately to every page, label, status and message.')}
              </p>
            </div>
            <div className="segmented" role="group" aria-label={t('Choose language')} style={{ display: 'flex', gap: 8 }}>
              {LANGUAGES.map((option) => (
                <button
                  key={option.code}
                  type="button"
                  className={`btn ${lang === option.code ? 'btn-primary' : 'btn-secondary'}`}
                  aria-pressed={lang === option.code}
                  onClick={() => {
                    setLang(option.code);
                    notify(option.code === 'am' ? 'ቋንቋ ተዘምኗል' : t('Language updated'));
                  }}
                >
                  {option.code === 'am'
                    ? 'አማርኛ'
                    : lang === 'am'
                      ? 'እንግሊዝኛ'
                      : 'English'}
                </button>
              ))}
            </div>
          </div>
        </Card>
      </div>

      <div style={{ marginTop: 18 }}>
        <Card
          title={t('Support contact')}
          subtitle={t('Shown to customers when payments are pending, rejected or delayed')}
          action={<StatusBadge status={isAdmin ? 'ADMIN EDITABLE' : 'READ ONLY'} />}
        >
          {loadingContact ? (
            <div className="grid three">
              {Array.from({ length: 3 }).map((_, index) => (
                <div className="field" key={index}>
                  <Skeleton width="45%" height={11} />
                  <div style={{ marginTop: 10 }}>
                    <Skeleton width="100%" height={38} radius={10} />
                  </div>
                </div>
              ))}
            </div>
          ) : isAdmin ? (
            <form onSubmit={saveSupportContact}>
              <div className="grid three">
                <div className="field">
                  <label htmlFor="support-email">{t('Support email')}</label>
                  <input
                    id="support-email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="support-phone">{t('Support phone')}</label>
                  <input
                    id="support-phone"
                    type="tel"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="support-note">{t('Verification note')}</label>
                  <input
                    id="support-note"
                    value={verificationNote}
                    onChange={(event) => setVerificationNote(event.target.value)}
                    maxLength={240}
                    required
                  />
                </div>
              </div>
              <button className="btn btn-primary" disabled={savingContact}>
                <Save size={16} /> {savingContact ? t('Saving…') : t('Save support contact')}
              </button>
            </form>
          ) : (
            <div className="grid three">
              <ContactValue icon={<Mail size={18} />} label={t('Email')} value={email} />
              <ContactValue icon={<Phone size={18} />} label={t('Phone')} value={phone} />
              <ContactValue icon={<MessageSquare size={18} />} label={t('Verification note')} value={verificationNote} />
            </div>
          )}
        </Card>
      </div>
      {toast ? <Toast {...toast} /> : null}
    </>
  );
}

function ContactValue({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="detail-box">
      <span>{label}</span>
      <strong style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {icon}
        {value || '—'}
      </strong>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const { lang } = useI18n();
  return <span className="badge blue">{enumLabel(status, lang)}</span>;
}
