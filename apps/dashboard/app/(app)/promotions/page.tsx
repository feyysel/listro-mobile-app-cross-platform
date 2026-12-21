'use client';

import { useCallback, useEffect, useState } from 'react';
import { Megaphone, Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

type Promotion = {
  id: string;
  title?: string | null;
  subtitle?: string | null;
  mediaType: 'IMAGE' | 'VIDEO';
  mediaAssetId: string;
  mediaUrl?: string | null;
  linkUrl?: string | null;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
};

async function uploadMedia(file: File) {
  const signed = await api<{ assetId: string; uploadUrl: string; mode: string }>('/uploads/sign', {
    method: 'POST',
    body: JSON.stringify({
      fileName: file.name,
      contentType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      entityType: 'PROMOTION_MEDIA',
    }),
  });
  const res = await fetch(signed.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.type || 'application/octet-stream' },
    body: file,
  });
  if (!res.ok) throw new Error('Upload failed');
  return signed.assetId;
}

export default function PromotionsPage() {
  const { t } = useI18n();
  const [items, setItems] = useState<Promotion[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [sortOrder, setSortOrder] = useState('0');
  const [isActive, setIsActive] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api<Promotion[]>('/promotions');
      setItems(data);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? t(e.message) : t('Could not load promotions.'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => { void load(); }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!file) { setError(t('Please choose an image or video.')); return; }
    const isVideo = file.type.startsWith('video/');
    const isImage = file.type.startsWith('image/');
    if (!isVideo && !isImage) { setError(t('Only image or video files are allowed.')); return; }
    setBusy(true);
    setError('');
    try {
      const mediaAssetId = await uploadMedia(file);
      await api('/promotions', {
        method: 'POST',
        body: JSON.stringify({
          title: title || undefined,
          subtitle: subtitle || undefined,
          mediaType: isVideo ? 'VIDEO' : 'IMAGE',
          mediaAssetId,
          linkUrl: linkUrl || undefined,
          isActive,
          sortOrder: Number(sortOrder || 0),
        }),
      });
      setFile(null);
      setTitle('');
      setSubtitle('');
      setLinkUrl('');
      setSortOrder('0');
      setIsActive(true);
      await load();
    } catch (e) {
      setError(e instanceof Error ? t(e.message) : t('Could not create promotion.'));
    } finally {
      setBusy(false);
    }
  }

  async function toggle(item: Promotion) {
    try {
      await api('/promotions/' + item.id, { method: 'PATCH', body: JSON.stringify({ isActive: !item.isActive }) });
      await load();
    } catch (e) {
      setError(e instanceof Error ? t(e.message) : t('Could not update promotion.'));
    }
  }

  async function remove(id: string) {
    if (!window.confirm(t('Delete this promotion?'))) return;
    try {
      await api('/promotions/' + id, { method: 'DELETE' });
      await load();
    } catch (e) {
      setError(e instanceof Error ? t(e.message) : t('Could not delete promotion.'));
    }
  }

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <p className="eyebrow">{t('Marketing')}</p>
          <h1 className="page-title">{t('Promotions')}</h1>
          <p className="page-subtitle">{t('Manage the sliding promotions shown on the mobile home screen. You can set 2 to 4 active photos or videos.')}</p>
        </div>
      </div>

      <div className="grid two">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">{t('Add promotion')}</h2>
              <p className="card-subtitle">{t('Upload a photo or video and publish it to the app home carousel (up to 4 active).')}</p>
            </div>
          </div>
          <form className="form-grid" onSubmit={create}>
            <label className="field">
              <span>{t('Media (image or video)')}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </label>
            <label className="field">
              <span>{t('Title')}</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('Promotion title')} />
            </label>
            <label className="field">
              <span>{t('Subtitle')}</span>
              <input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder={t('Short description')} />
            </label>
            <label className="field">
              <span>{t('Link URL (optional)')}</span>
              <input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://..." />
            </label>
            <div className="grid two">
              <label className="field">
                <span>{t('Sort order')}</span>
                <input type="number" min={0} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
              </label>
              <label className="field" style={{ display: 'flex', gap: 10, alignItems: 'center', paddingTop: 28 }}>
                <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
                <span>{t('Active')}</span>
              </label>
            </div>
            {error ? <p className="form-error">{error}</p> : null}
            <button className="btn btn-primary" type="submit" disabled={busy}>
              <Plus size={16} /> {busy ? t('Saving...') : t('Add promotion')}
            </button>
          </form>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">{t('Current promotions')}</h2>
              <p className="card-subtitle">{t('These appear in the mobile home carousel.')}</p>
            </div>
          </div>
          {loading ? <p className="muted">{t('Loading...')}</p> : items.length === 0 ? (
            <div className="empty-state">
              <Megaphone size={28} />
              <p>{t('No promotions yet.')}</p>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 12 }}>
              {items.map((item) => (
                <div key={item.id} className="list-row" style={{ alignItems: 'flex-start', gap: 12 }}>
                  <div style={{ width: 96, height: 64, borderRadius: 12, overflow: 'hidden', background: '#111827', flex: '0 0 auto', display: 'grid', placeItems: 'center' }}>
                    {item.mediaType === 'IMAGE' && item.mediaUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.mediaUrl} alt={item.title ?? 'Promotion'} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      <span style={{ color: '#fff', fontSize: 12, fontWeight: 700 }}>{item.mediaType === 'VIDEO' ? 'VIDEO' : 'MEDIA'}</span>
                    )}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <strong>{item.title || t('Untitled promotion')}</strong>
                      <span className={item.isActive ? 'badge green' : 'badge gray'}>{item.isActive ? t('Active') : t('Inactive')}</span>
                      <span className="badge blue">{item.mediaType}</span>
                    </div>
                    {item.subtitle ? <p className="muted" style={{ margin: '4px 0 0' }}>{item.subtitle}</p> : null}
                    <p className="muted" style={{ margin: '4px 0 0', fontSize: 12 }}>{t('Sort order')}: {item.sortOrder}</p>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn btn-secondary btn-sm" type="button" onClick={() => void toggle(item)}>{item.isActive ? t('Hide') : t('Show')}</button>
                    <button className="btn btn-secondary btn-sm" type="button" onClick={() => void remove(item.id)} aria-label={t('Delete')}><Trash2 size={15} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
