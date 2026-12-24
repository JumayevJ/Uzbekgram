'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, CalendarDays, MessageCircleMore, Snowflake } from 'lucide-react';
import Avatar from '../../../components/Avatar';
import WinterControl from '../../../components/WinterControl';
import { api, User } from '../../../lib/api';
import { formatLastSeen } from '../../../lib/presence';

type PublicProfile = User & { createdAt: string };

export default function PublicProfilePage() {
  const params = useParams<{ username: string }>();
  const router = useRouter();
  const username = (params.username ?? '').replace(/^@/, '');
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    api<PublicProfile>(`/api/users/profile/${encodeURIComponent(username)}`, { signal: controller.signal })
      .then(setProfile).catch(failure => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Profil ochilmadi.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [username]);

  async function startChat() {
    if (!profile || busy) return;
    setBusy(true); setError('');
    try {
      const conversation = await api<{ id: string }>('/api/conversations/direct', { method: 'POST', body: JSON.stringify({ userId: profile.id }) });
      router.push(`/chat?conversation=${encodeURIComponent(conversation.id)}`);
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Suhbat ochilmadi.'); setBusy(false); }
  }

  return <main className="profile-page">
    <WinterControl className="profile-winter" />
    <header className="profile-page-header"><button className="icon-btn" onClick={() => router.back()} aria-label="Orqaga"><ArrowLeft size={20}/></button><div><span className="eyebrow">UZBEKGRAM</span><h1>Foydalanuvchi profili</h1></div></header>
    {loading ? <div className="profile-loading" role="status">Profil yuklanmoqda…</div> : error && !profile ? <section className="profile-public-card"><div className="profile-error" role="alert">{error}</div><button className="button-primary" onClick={() => router.push('/chat')}>Suhbatlarga qaytish</button></section> : profile && <section className="profile-public-card">
      <div className="profile-public-top"><Avatar user={profile} size="large" /><div><h2>{`${profile.firstName} ${profile.lastName}`.trim() || profile.username}</h2><span className="profile-handle">@{profile.username}</span></div></div>
      <p className="profile-public-bio">{profile.bio || 'Hozircha bio qo‘shilmagan.'}</p>
      {formatLastSeen(profile.lastSeen) && <p className="profile-handle">{formatLastSeen(profile.lastSeen)}</p>}
      <div className="profile-public-meta"><span><CalendarDays size={17}/> {new Intl.DateTimeFormat('uz-UZ', { month: 'long', year: 'numeric' }).format(new Date(profile.createdAt))} dan beri</span><span><Snowflake size={17}/> Uzbekgram a’zosi</span></div>
      {error && <div className="profile-error" role="alert">{error}</div>}
      <button className="button-primary profile-message-button" disabled={busy} onClick={() => void startChat()}><MessageCircleMore size={19}/>{busy ? 'Suhbat ochilmoqda…' : 'Xabar yozish'}</button>
    </section>}
  </main>;
}
