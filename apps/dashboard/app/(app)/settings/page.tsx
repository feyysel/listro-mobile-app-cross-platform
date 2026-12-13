'use client';

import { LogOut, Mail, MessageSquare, Phone, Save, Server, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Card, Skeleton, Toast } from '@/components/ui';
import { api, logout, patch } from '@/lib/api';
import { detachPushFromAccount } from '@/lib/push';
import { useStoredUser } from '@/lib/session';
import type { SessionUser, SupportContact } from '@/lib/types';

export default function SettingsPage() {
  const router = useRouter();
  const user = useStoredUser<SessionUser>();
  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1';
  const isAdmin = user?.role === 'ADMIN';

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
        notify(error instanceof Error ? error.message : 'Unable to load support contact', true);
      })
      .finally(() => {
        if (active) setLoadingContact(false);
      });
    return () => {
      active = false;
    };
  }, [notify]);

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
      notify('Support contact updated');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to save support contact', true);
    } finally {
      setSavingContact(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <div className="eyebrow">Workspace</div>
          <h1 className="title">Settings</h1>
          <p className="subtitle">Session, access and integration details.</p>
        </div>
      </div>

      <div className="grid two">
        <Card title="Signed-in profile" subtitle="Your active Listro session" action={<StatusBadge status={user?.role ?? 'MEMBER'} />}>
          <div className="detail-grid">
            <div className="detail-box"><span>Name</span><strong>{user?.firstName ?? '—'} {user?.lastName ?? ''}</strong></div>
            <div className="detail-box"><span>Email</span><strong>{user?.email ?? '—'}</strong></div>
            <div className="detail-box"><span>User ID</span><strong>{user?.id ?? '—'}</strong></div>
            <div className="detail-box"><span>Customer ID</span><strong>{user?.customerId ?? '—'}</strong></div>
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
              <LogOut size={16} /> Sign out
            </button>
          </div>
        </Card>

        <div className="grid">
          <Card title="API connection" subtitle="Backend used by this dashboard">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span className="stat-icon teal"><Server size={19} /></span>
              <div>
                <strong>{apiBase}</strong>
                <div className="cell-muted">Swagger docs at /api/docs</div>
              </div>
            </div>
          </Card>
          <Card title="Security" subtitle="Access model">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span className="stat-icon"><ShieldCheck size={19} /></span>
              <div>
                <strong>Role-based access enforced server-side</strong>
                <div className="cell-muted">JWT access tokens, hashed refresh tokens and audit logs.</div>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <div style={{ marginTop: 18 }}>
        <Card
          title="Support contact"
          subtitle="Shown to customers when payments are pending, rejected or delayed"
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
                  <label htmlFor="support-email">Support email</label>
                  <input
                    id="support-email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="support-phone">Support phone</label>
                  <input
                    id="support-phone"
                    type="tel"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="support-note">Verification note</label>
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
                <Save size={16} /> {savingContact ? 'Saving…' : 'Save support contact'}
              </button>
            </form>
          ) : (
            <div className="grid three">
              <ContactValue icon={<Mail size={18} />} label="Email" value={email} />
              <ContactValue icon={<Phone size={18} />} label="Phone" value={phone} />
              <ContactValue icon={<MessageSquare size={18} />} label="Verification note" value={verificationNote} />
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
  return <span className="badge blue">{status}</span>;
}
