'use client';

import { type FormEvent, useEffect, useRef, useState } from 'react';
import { ArrowRight, Inbox, Mail, Moon, Sun } from 'lucide-react';
import { api } from '../lib/api';
import { useTheme } from '../lib/useTheme';
import WinterControl from './WinterControl';
import Link from 'next/link';

type Attempt = { attemptId: string; resendAfter: number };

export default function EmailAuthForm() {
  const { theme, setTheme, ready } = useTheme();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const codeField = useRef<HTMLInputElement>(null);

  useEffect(() => { if (attempt) codeField.current?.focus(); }, [attempt]);
  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setTimeout(() => setSeconds(value => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  async function sendCode() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await api<Attempt>('/api/auth/email/start', { method: 'POST', body: JSON.stringify({ email }) });
      setAttempt(result);
      setCode('');
      setSeconds(result.resendAfter);
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Kod yuborilmadi.'); }
    finally { setBusy(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!attempt) { await sendCode(); return; }
    if (busy || code.length !== 6) return;
    setBusy(true);
    setError('');
    try {
      await api('/api/auth/email/verify', { method: 'POST', body: JSON.stringify({ attemptId: attempt.attemptId, code }) });
      window.location.assign('/chat');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Kodni tasdiqlab bo‘lmadi.');
      setBusy(false);
    }
  }

  return <main className="email-auth">
    <button className="icon-btn auth-theme" aria-label="Mavzuni almashtirish" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? <Sun size={20}/> : <Moon size={20}/>}</button>
    <WinterControl className="auth-winter" />
    <div className="email-auth-frame">
      <aside className="email-auth-brand" aria-label="Uzbekgram">
        <div className="email-brand-name"><img src="/brand.png" width="44" height="44" alt="" /><span>Uzbekgram</span></div>
        <div className="email-brand-art" aria-hidden="true"><div className="email-orbit" /><div className="email-art-mail"><Mail size={60} strokeWidth={1.35} /></div><span className="email-art-star">✦</span></div>
        <div className="auth-story"><span className="auth-eyebrow">YAQINLAR DOIMO YAQIN</span><h2>Bir xabar.<br/>Yangi suhbat.</h2></div>
        <p>Yaqinlaringizni toping va xabar, ovoz yoki fayl ulashing.</p>
      </aside>
      <section className="email-auth-card" aria-labelledby="email-auth-title">
        <div className="email-auth-mark" aria-hidden="true">{attempt ? <Inbox size={24} /> : <Mail size={24} />}</div>
        <h1 id="email-auth-title">{attempt ? 'Emailingizni tekshiring' : 'Email orqali kirish'}</h1>
        {attempt ? <p><strong>{email}</strong> manziliga 6 xonali kod yuborildi. Xat ko‘rinmasa, spam papkasini ham tekshiring.</p> : <p>Bitta kod bilan kiring. Bu birinchi tashrifingiz bo‘lsa, hisobingiz avtomatik yaratiladi.</p>}
        <form className="email-auth-form" onSubmit={submit}>
          {attempt ? <label>Kirish kodi<input ref={codeField} className="email-code" aria-describedby="code-help" value={code} onChange={event => { setCode(event.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" required /></label>
            : <label>Email manzili<input disabled={!ready} value={email} onChange={event => setEmail(event.target.value)} type="email" autoComplete="email" maxLength={254} placeholder="siz@example.com" required /></label>}
          {attempt && <small id="code-help" className="code-help">Emaildagi 6 xonali kodni kiriting yoki nusxalab joylang.</small>}
          {error && <div className="form-error" role="alert">{error}</div>}
          <button className="email-auth-primary" type="submit" disabled={!ready || busy || (attempt !== null && code.length !== 6)}>{busy ? 'Kuting…' : attempt ? 'Tasdiqlash' : 'Kod yuborish'} <ArrowRight size={18} aria-hidden="true" /></button>
        </form>
        {attempt && <div className="email-auth-actions">
          <button type="button" disabled={busy} onClick={() => { setAttempt(null); setCode(''); setError(''); }}>Emailni o‘zgartirish</button>
          <button type="button" disabled={busy || seconds > 0} onClick={() => void sendCode()}>{seconds > 0 ? `Qayta yuborish (${seconds} s)` : 'Kodni qayta yuborish'}</button>
        </div>}
        <p className="auth-privacy-note">Xabarlar serverda saqlanadi, uchidan uchigacha shifrlanmagan. <Link href="/privacy">Maxfiylik haqida</Link></p>
      </section>
    </div>
  </main>;
}
