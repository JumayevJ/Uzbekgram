'use client';

import { useEffect, useState } from 'react';
import { Eye, Pencil, Save } from 'lucide-react';
import { api } from '../lib/api';
import type { PrivacyNoticeData } from './PrivacyNotice';

export default function PrivacyEditor({ onNotice }: { onNotice: (message: string) => void }) {
  const [saved, setSaved] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    api<PrivacyNoticeData>('/api/admin/privacy-notice').then(value => {
      if (active) { setSaved(value.content); setDraft(value.content); }
    }).catch(() => { if (active) setError('Matnni yuklab bo‘lmadi. Bo‘limni qayta oching.'); });
    return () => { active = false; };
  }, []);
  async function save() {
    setBusy(true); setError('');
    try {
      const result = await api<PrivacyNoticeData>('/api/admin/privacy-notice', { method: 'PATCH', body: JSON.stringify({ content: draft }) });
      setSaved(result.content); setDraft(result.content); onNotice('Maxfiylik matni saqlandi.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Matn saqlanmadi.'); }
    finally { setBusy(false); }
  }
  return <div className="privacy-editor">
    <div className="admin-section-heading"><div><h2>Maxfiylik matni</h2><p>Maxfiylik sahifasiga qo‘shimcha izoh yozing.</p></div></div>
    {error && <p role="alert">{error}</p>}
    {saved === null ? <p>{error ? 'Yuklash amalga oshmadi.' : 'Matn yuklanmoqda…'}</p> : <>
      <div className="privacy-editor-switch"><button className={!preview ? 'active' : ''} onClick={() => setPreview(false)}><Pencil size={16}/> Tahrirlash</button><button className={preview ? 'active' : ''} onClick={() => setPreview(true)}><Eye size={16}/> Ko‘rib chiqish</button></div>
      {preview ? <div className="privacy-editor-preview"><strong>Qo‘shimcha ma’lumot</strong><p>{draft || 'Hali qo‘shimcha matn yo‘q.'}</p></div> : <label>Foydalanuvchilarga ko‘rinadigan izoh<textarea value={draft} maxLength={4000} rows={8} onChange={event => setDraft(event.target.value)} placeholder="Qo‘shimcha izohni yozing…"/><small>{draft.length} / 4000 belgi</small></label>}
      <p className="privacy-editor-hint">Asosiy maxfiylik izohi sahifada doim ko‘rinadi.</p>
      <div className="privacy-editor-actions"><button className="admin-cancel" disabled={busy || draft === saved} onClick={() => setDraft(saved)}>O‘zgarishni bekor qilish</button><button className="admin-primary" disabled={busy || draft.trim() === saved} onClick={() => void save()}><Save size={16}/> {busy ? 'Saqlanmoqda…' : 'Saqlash'}</button></div>
    </>}
  </div>;
}
