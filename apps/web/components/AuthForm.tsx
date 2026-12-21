'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, LockKeyhole, Mail, MessageCircleMore, UserRound } from 'lucide-react';
import { api } from '../lib/api';
import { googleMessage, openGoogle } from '../lib/google';

export default function AuthForm({ mode, googleStatus }: { mode: 'login' | 'register'; googleStatus?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(googleMessage(googleStatus));
  const [form, setForm] = useState({ firstName: '', lastName: '', username: '', email: '', identity: '', password: '', inviteCode: '' });
  const register = mode === 'register';
  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(''); setBusy(true);
    try {
      await api(`/api/auth/${register ? 'register' : 'login'}`, {
        method: 'POST', body: JSON.stringify(register
          ? { firstName: form.firstName, lastName: form.lastName, username: form.username, email: form.email, password: form.password, inviteCode: form.inviteCode }
          : { identity: form.identity, password: form.password }),
      });
      router.replace('/chat'); router.refresh();
    } catch (err) { setError(err instanceof Error ? err.message : 'Kutilmagan xatolik'); }
    finally { setBusy(false); }
  }
  async function google() {
    setError(''); setBusy(true);
    try { await openGoogle(mode, register ? form.inviteCode : undefined); }
    catch (err) {
      const message = err instanceof Error ? err.message : 'Google orqali kirish amalga oshmadi.';
      setError(message === 'Beta invitation code required' ? 'Google orqali ro‘yxatdan o‘tish uchun beta taklif kodini kiriting.' : message);
      setBusy(false);
    }
  }
  const field = (key: keyof typeof form, label: string, type = 'text', placeholder = '', required = true) => (
    <label className="field" key={key}><span>{label}</span>
      <input autoComplete={key === 'password' ? register ? 'new-password' : 'current-password' : key === 'identity' ? 'username' : key}
        required={required} type={type} placeholder={placeholder} minLength={key === 'password' ? 8 : undefined}
        value={form[key]} onChange={event => setForm(old => ({ ...old, [key]: event.target.value }))} />
    </label>
  );
  return <main className="auth-screen">
    <div className="auth-glow auth-glow-one" /><div className="auth-glow auth-glow-two" />
    <div className="auth-card">
      <div className="auth-brand"><div className="brand-symbol"><MessageCircleMore size={31} /></div><strong>uzbekgram<span>.</span></strong></div>
      <div className="auth-kicker">CONNECT WITHOUT BOUNDARIES</div>
      <h1>{register ? 'Hisob yaratish' : 'Xush kelibsiz!'}</h1>
      <p>{register ? 'Do‘stlar bilan bir lahzada bog‘laning.' : 'Suhbatlaringizni davom ettirish uchun tizimga kiring.'}</p>
      <form onSubmit={submit} className="auth-form">
        {register && <div className="field-row">{field('firstName', 'Ism', 'text', 'Javohir')}{field('lastName', 'Familiya', 'text', 'Jumayev', false)}</div>}
        {register && <>{field('username', 'Username', 'text', 'javohir08')}{field('email', 'Elektron pochta', 'email', 'example@email.com')}</>}
        {!register && field('identity', 'Email yoki username', 'text', 'Username / Email')}
        {field('password', 'Parol', 'password', 'Kamida 8 ta belgi')}
        {register && field('inviteCode', 'Beta taklif kodi (kerak bo‘lsa)', 'password', 'Taklif kodi', false)}
        {error && <div role="alert" className="form-error">{error}</div>}
        <button className="button-google full-width" disabled={busy} type="button" onClick={google}>{register ? 'Google bilan ro‘yxatdan o‘tish' : 'Google orqali kirish'}</button>
        <button className="button-primary full-width" disabled={busy} type="submit">{busy ? 'Tekshirilmoqda...' : register ? 'Hisob yaratish' : 'Kirish'} <ArrowRight size={17} /></button>
      </form>
      <div className="auth-switch">{register ? 'Akkauntingiz bormi?' : 'Akkauntingiz yo‘qmi?'} <Link href={register ? '/login' : '/register'}>{register ? 'Kirish' : 'Ro‘yxatdan o‘tish'}</Link></div>
      <div className="auth-footer"><LockKeyhole size={13} /> Suhbatlarga kirish huquqi serverda tekshiriladi <Mail size={13} /><UserRound size={13} /></div>
    </div>
  </main>;
}
