'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Image as ImageIcon, Megaphone, Plus, Trash2, Video, Eye, EyeOff } from 'lucide-react';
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

  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : ''), [file]);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);
  const isVideoFile = file?.type.startsWith('video/') ?? false;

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

  const activeCount = items.filter((i) => i.isActive).length;

  return (
    <div className="page-stack">
      <div className="page-header" style={{ alignItems: 'flex-start' }}>
        <div>
          <p className="eyebrow">{t('Marketing')}</p>
          <h1 className="page-title">{t('Promotions')}</h1>
          <p className="page-subtitle">{t('Manage the sliding promotions shown on the mobile home screen. You can set 2 to 4 active photos or videos.')}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge blue">{activeCount}/4 {t('Active')}</span>
          <span className="badge gray">{items.length} {t('Total')}</span>
        </div>
      </div>

      <div className="grid two" style={{ alignItems: 'start' }}>
        <section className="card" style={{ overflow: 'hidden' }}>
          <div className="card-header">
            <div>
              <h2 className="card-title">{t('Add promotion')}</h2>
              <p className="card-subtitle">{t('Upload a photo or video and publish it to the app home carousel (up to 4 active).')}</p>
            </div>
          </div>
          <form className="form-grid" onSubmit={create} style={{ padding: 20 }}>
            <label
              className="field"
              style={{
                border: '1.5px dashed var(--line, #d7dbe7)',
                borderRadius: 18,
                padding: 16,
                background: 'linear-gradient(180deg, rgba(99,102,241,0.04), rgba(255,255,255,0))',
                cursor: 'pointer',
              }}
            >
              <span style={{ fontWeight: 700 }}>{t('Media (image or video)')}</span>
              <div style={{ marginTop: 10, borderRadius: 14, overflow: 'hidden', background: '#0f172a', minHeight: 180, display: 'grid', placeItems: 'center', position: 'relative' }}>
                {previewUrl ? (
                  isVideoFile ? (
                    <video src={previewUrl} muted loop autoPlay playsInline style={{ width: '100%', height: 220, objectFit: 'cover', display: 'block' }} />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={previewUrl} alt="Preview" style={{ width: '100%', height: 220, objectFit: 'cover', display: 'block' }} />
                  )
                ) : (
                  <div style={{ textAlign: 'center', color: '#cbd5e1', padding: 24 }}>
                    <div style={{ width: 52, height: 52, borderRadius: 16, background: 'rgba(255,255,255,0.08)', display: 'grid', placeItems: 'center', margin: '0 auto 10px' }}>
                      <ImageIcon size={22} />
                    </div>
                    <div style={{ fontWeight: 700, color: '#fff' }}>{t('Choose photo or video')}</div>
                    <div style={{ fontSize: 12, marginTop: 4 }}>{t('JPG, PNG, WEBP, MP4, WEBM')}</div>
                  </div>
                )}
              </div>
              <input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime" onChange={(e) => setFile(e.target.files?.[0] ?? null)} style={{ marginTop: 10 }} />
            </label>

            <div className="grid two">
              <label className="field">
                <span>{t('Title')}</span>
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('Promotion title')} />
              </label>
              <label className="field">
                <span>{t('Sort order')}</span>
                <input type="number" min={0} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
              </label>
            </div>

            <label className="field">
              <span>{t('Subtitle')}</span>
              <input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder={t('Short description')} />
            </label>

            <label className="field">
              <span>{t('Link URL (optional)')}</span>
              <input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://..." />
            </label>

            <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 14, fontWeight: 600 }}>
              <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
              <span>{t('Publish as active')}</span>
            </label>

            {error ? <p className="form-error" style={{ margin: 0 }}>{error}</p> : null}

            <button className="btn btn-primary" type="submit" disabled={busy} style={{ justifyContent: 'center' }}>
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

          {loading ? (
            <div style={{ padding: 20, display: 'grid', gap: 12 }}>
              {[1,2].map((i) => <div key={i} style={{ height: 96, borderRadius: 16, background: 'var(--surface-2, #f3f4f8)' }} />)}
            </div>
          ) : items.length === 0 ? (
            <div className="empty-state" style={{ padding: 36, textAlign: 'center' }}>
              <div style={{ width: 56, height: 56, borderRadius: 18, background: 'rgba(99,102,241,0.1)', color: 'var(--primary, #6366f1)', display: 'grid', placeItems: 'center', margin: '0 auto 12px' }}>
                <Megaphone size={26} />
              </div>
              <p style={{ fontWeight: 700, margin: 0 }}>{t('No promotions yet.')}</p>
              <p className="muted" style={{ marginTop: 6 }}>{t('Add 2 to 4 promotions to make the home screen feel alive.')}</p>
            </div>
          ) : (
            <div style={{ padding: 16, display: 'grid', gap: 14 }}>
              {items.map((item) => (
                <div key={item.id} style={{ display: 'grid', gridTemplateColumns: '132px 1fr', gap: 14, padding: 12, border: '1px solid var(--line, #e7e9f2)', borderRadius: 18, background: 'var(--surface, #fff)' }}>
                  <div style={{ width: 132, height: 92, borderRadius: 14, overflow: 'hidden', background: '#0f172a', position: 'relative' }}>
                    {item.mediaType === 'IMAGE' && item.mediaUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.mediaUrl} alt={item.title ?? 'Promotion'} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : item.mediaType === 'VIDEO' && item.mediaUrl ? (
                      <video src={item.mediaUrl} muted loop autoPlay playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      <div style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', color: '#fff' }}>
                        {item.mediaType === 'VIDEO' ? <Video size={24} /> : <ImageIcon size={24} />}
                      </div>
                    )}
                    <span style={{ position: 'absolute', left: 8, top: 8, padding: '4px 8px', borderRadius: 999, background: 'rgba(0,0,0,0.45)', color: '#fff', fontSize: 10, fontWeight: 800, letterSpacing: 0.3 }}>
                      {item.mediaType}
                    </span>
                  </div>
                  <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 15 }}>{item.title || t('Untitled promotion')}</strong>
                          <span className={item.isActive ? 'badge green' : 'badge gray'}>{item.isActive ? t('Active') : t('Inactive')}</span>
                        </div>
                        <p className="muted" style={{ margin: '4px 0 0', fontSize: 13, lineHeight: 1.45 }}>
                          {item.subtitle || t('No description')}
                        </p>
                      </div>
                      <span className="badge blue">#{item.sortOrder}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', marginTop: 'auto', flexWrap: 'wrap' }}>
                      <span className="muted" style={{ fontSize: 12 }}>
                        {item.linkUrl ? t('Has link') : t('No link')}
                      </span>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button className="btn btn-secondary btn-sm" type="button" onClick={() => void toggle(item)}>
                          {item.isActive ? <EyeOff size={14} /> : <Eye size={14} />} {item.isActive ? t('Hide') : t('Show')}
                        </button>
                        <button className="btn btn-secondary btn-sm" type="button" onClick={() => void remove(item.id)} aria-label={t('Delete')} style={{ color: '#dc2626' }}>
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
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
