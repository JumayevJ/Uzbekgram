'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, BarChart3, ChevronLeft, ChevronRight, Eye, FileText, MessageCircleMore, Pencil, RefreshCw, Search, ShieldCheck, Trash2, Users, X } from 'lucide-react';
import WinterControl from './WinterControl';
import PrivacyEditor from './PrivacyEditor';
import { api } from '../lib/api';

type AdminUser = { id: string; email: string; username: string; firstName: string; lastName: string; createdAt: string; deletedAt: string | null; lastSeen: string | null; showActivity: boolean; _count: { memberships: number; messages: number } };
type AdminConversation = { id: string; type: 'DIRECT' | 'GROUP' | 'CHANNEL'; name: string | null; updatedAt: string; members: { user: { id: string; username: string; firstName: string; lastName: string; deletedAt: string | null } }[]; messages: { createdAt: string }[]; _count: { messages: number } };
type AdminMessage = { id: string; content: string; createdAt: string; deletedAt: string | null; sender: { id: string; username: string; firstName: string; lastName: string; avatarUrl: string | null }; attachment: { mime: string; size: number } | null; replyTo: { id: string; content: string; deletedAt: string | null } | null };
type AuditEvent = { id: string; action: string; targetUserId: string | null; conversationId: string | null; createdAt: string };
type Tab = 'overview' | 'users' | 'conversations' | 'audit' | 'privacy';
type Overview = { activeUsers: number; closedUsers: number; newUsers: number; groups: number; channels: number; conversations: number; updatedAt: string };
const auditLabels: Record<string, string> = { admin_panel_open: 'Panelga kirish', user_list: 'Foydalanuvchilar ro‘yxati', user_profile_edit: 'Profil tahrirlandi', owner_profile_edit: 'Egasi profili tahrirlandi', user_account_close: 'Akkaunt yopildi', privacy_notice_updated: 'Maxfiylik izohi yangilandi', owner_username_claim: 'Username olindi', conversation_list: 'Suhbatlar ro‘yxati', conversation_message_history_read: 'Suhbat tarixi ko‘rildi', conversation_owner_transfer_on_account_close: 'Guruh egasi almashtirildi' };
const displayName = (value: { firstName: string; lastName: string; username: string }) => `${value.firstName} ${value.lastName}`.trim() || `@${value.username}`;
const dateTime = (value: string) => new Intl.DateTimeFormat('uz-UZ', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

export default function AdminPanel() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>('users');
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [userPage, setUserPage] = useState(1);
  const [userQuery, setUserQuery] = useState('');
  const [userStatus, setUserStatus] = useState('all');
  const [userSort, setUserSort] = useState('newest');
  const [usersLoading, setUsersLoading] = useState(false);
  const userRequest = useRef(0);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [panelLoading, setPanelLoading] = useState(false);
  const [panelError, setPanelError] = useState('');
  const [auditPage, setAuditPage] = useState(1);
  const [auditAction, setAuditAction] = useState('');
  const [conversations, setConversations] = useState<AdminConversation[]>([]);
  const [conversationPage, setConversationPage] = useState(1);
  const [selectedConversation, setSelectedConversation] = useState<AdminConversation | null>(null);
  const [messages, setMessages] = useState<AdminMessage[]>([]);
  const [messageCursor, setMessageCursor] = useState<string | null>(null);
  const [audit, setAudit] = useState<AuditEvent[]>([]);
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [form, setForm] = useState({ username: '', firstName: '', lastName: '' });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    api('/api/admin/session').then(() => setAllowed(true)).catch(() => setAllowed(false));
  }, []);
  const loadUsers = useCallback(async (query = userQuery, page = userPage) => {
    const request = ++userRequest.current;
    setUsersLoading(true);
    try {
      const rows = await api<AdminUser[]>(`/api/admin/users?q=${encodeURIComponent(query)}&page=${page}&status=${userStatus}&sort=${userSort}`);
      if (request === userRequest.current) setUsers(rows);
    }
    catch (error) { if (request === userRequest.current) setNotice(error instanceof Error ? error.message : 'Foydalanuvchilar yuklanmadi.'); }
    finally { if (request === userRequest.current) setUsersLoading(false); }
  }, [userQuery, userPage, userStatus, userSort]);
  const loadConversations = useCallback(async (page = conversationPage) => {
    try { setConversations(await api<AdminConversation[]>(`/api/admin/conversations?page=${page}`)); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Suhbatlar yuklanmadi.'); }
  }, [conversationPage]);
  useEffect(() => {
    if (!allowed || tab !== 'users') return;
    setUsers([]); setUsersLoading(true);
    const timer = setTimeout(() => void loadUsers(), 250);
    return () => { clearTimeout(timer); userRequest.current++; };
  }, [allowed, tab, loadUsers, refresh]);
  useEffect(() => { if (allowed && tab === 'conversations') void loadConversations(); }, [allowed, tab, loadConversations]);
  useEffect(() => {
    if (!allowed || (tab !== 'audit' && tab !== 'overview')) return;
    const controller = new AbortController();
    setPanelLoading(true); setPanelError(''); setAudit([]);
    const path = tab === 'overview' ? '/api/admin/overview' : `/api/admin/audit?page=${auditPage}&action=${encodeURIComponent(auditAction)}`;
    api<Overview | AuditEvent[]>(path, { signal: controller.signal }).then(result => {
      if (controller.signal.aborted) return;
      if (tab === 'overview') setOverview(result as Overview); else setAudit(result as AuditEvent[]);
    }).catch(error => { if (!controller.signal.aborted) setPanelError(error instanceof Error ? error.message : 'Ma’lumot yuklanmadi.'); })
      .finally(() => { if (!controller.signal.aborted) setPanelLoading(false); });
    return () => controller.abort();
  }, [allowed, tab, auditPage, auditAction, refresh]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 4500);
    return () => clearTimeout(timer);
  }, [notice]);

  async function openConversation(conversation: AdminConversation) {
    setSelectedConversation(conversation); setMessages([]); setMessageCursor(null); setBusy(true);
    try {
      const page = await api<{ messages: AdminMessage[]; nextCursor: string | null }>(`/api/admin/conversations/${conversation.id}/messages`);
      setMessages(page.messages); setMessageCursor(page.nextCursor);
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Xabarlar ochilmadi.'); }
    finally { setBusy(false); }
  }
  async function loadOlderMessages() {
    if (!selectedConversation || !messageCursor || busy) return;
    setBusy(true);
    try {
      const page = await api<{ messages: AdminMessage[]; nextCursor: string | null }>(`/api/admin/conversations/${selectedConversation.id}/messages?before=${encodeURIComponent(messageCursor)}`);
      setMessages(current => [...page.messages, ...current]); setMessageCursor(page.nextCursor);
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Xabarlar yuklanmadi.'); }
    finally { setBusy(false); }
  }
  function startEdit(user: AdminUser) {
    setEditing(user); setForm({ username: user.username, firstName: user.firstName, lastName: user.lastName });
  }
  async function saveUser() {
    if (!editing || busy) return;
    setBusy(true);
    try {
      await api(`/api/admin/users/${editing.id}`, { method: 'PATCH', body: JSON.stringify(form) });
      setEditing(null); setNotice('Profil yangilandi.'); await loadUsers();
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Profil saqlanmadi.'); }
    finally { setBusy(false); }
  }
  async function closeAccount(user: AdminUser) {
    if (!window.confirm(`${displayName(user)} akkaunti yopilsinmi? Xabarlar tarixi saqlanadi, profil ma’lumotlari anonim qilinadi.`)) return;
    setBusy(true);
    try {
      await api(`/api/admin/users/${user.id}/close`, { method: 'POST', body: '{}' });
      setNotice('Akkaunt yopildi. Suhbat tarixi anonim holda saqlandi.'); await loadUsers();
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Akkaunt yopilmadi.'); }
    finally { setBusy(false); }
  }

  if (allowed === null) return <main className="admin-shell"><div className="admin-loading">Admin panel tekshirilmoqda…</div><WinterControl className="admin-winter" /></main>;
  if (!allowed) return <main className="admin-shell"><WinterControl className="admin-winter" /><section className="admin-denied"><ShieldCheck size={42}/><h1>Admin ruxsati kerak</h1><p>Bu sahifa loyiha egasi uchun ochiq.</p><Link className="admin-back" href="/chat"><ArrowLeft size={17}/> Suhbatlarga qaytish</Link></section></main>;

  return <main className="admin-shell">
    <WinterControl className="admin-winter" />
    <header className="admin-header"><Link href="/chat" className="admin-back"><ArrowLeft size={18}/> Suhbatlar</Link><div className="admin-title"><ShieldCheck size={25}/><div><span className="eyebrow">UZBEKGRAM EGASI</span><h1>Boshqaruv paneli</h1></div></div><span className="admin-secure">Yopiq admin</span></header>
    <section className="admin-privacy-note"><Eye size={18}/><span>Profil va yozishmalarni ko‘rish amallari audit jurnaliga yoziladi. Akkaunt yopilganda eski xabarlar saqlanib, muallif nomi anonim qilinadi.</span></section>
    <nav className="admin-tabs" aria-label="Admin bo‘limlari">
      <button className={tab === 'overview' ? 'active' : ''} onClick={() => setTab('overview')}><BarChart3 size={17}/> Umumiy holat</button>
      <button className={tab === 'users' ? 'active' : ''} onClick={() => setTab('users')}><Users size={17}/> Foydalanuvchilar</button>
      <button className={tab === 'conversations' ? 'active' : ''} onClick={() => setTab('conversations')}><MessageCircleMore size={17}/> Suhbatlar</button>
      <button className={tab === 'audit' ? 'active' : ''} onClick={() => setTab('audit')}><FileText size={17}/> Audit jurnali</button>
      <button className={tab === 'privacy' ? 'active' : ''} onClick={() => setTab('privacy')}><ShieldCheck size={17}/> Maxfiylik matni</button>
    </nav>
    <section className="admin-content">
      {tab === 'overview' && <>
        <div className="admin-section-heading"><div><h2>Umumiy holat</h2><p>{overview ? `Yangilangan vaqt ${dateTime(overview.updatedAt)}` : 'Hisoblar va hamjamiyatlar statistikasi'}</p></div><button className="admin-refresh" disabled={panelLoading} onClick={() => setRefresh(v => v + 1)}><RefreshCw size={17}/> Yangilash</button></div>
        {panelLoading && <p role="status">Yuklanmoqda…</p>}{panelError && <p role="alert" className="form-error">{panelError}</p>}
        {overview && <div className="admin-stats">{([
          ['activeUsers', 'Faol hisoblar'], ['closedUsers', 'Yopilgan hisoblar'], ['newUsers', 'Oxirgi 7 kunda qo‘shilgan'], ['groups', 'Guruhlar'], ['channels', 'Kanallar'], ['conversations', 'Shaxsiy suhbatlar'],
        ] as const).map(([key, label]) => <article className="admin-stat" key={key}><span>{label}</span><strong>{overview[key].toLocaleString('uz-UZ')}</strong></article>)}</div>}
        <p className="admin-stats-note">Faol hisoblar — yopilmagan akkauntlar soni. Statistika sahifa ochilganda yoki yangilanganda olinadi.</p>
      </>}
      {tab === 'privacy' && <PrivacyEditor onNotice={setNotice}/>}
      {tab === 'users' && <>
        <div className="admin-section-heading"><div><h2>Foydalanuvchilar</h2><p>Ism, username yoki email bo‘yicha qidiring.</p></div><div className="admin-search"><Search size={17}/><input aria-label="Foydalanuvchilarni qidirish" value={userQuery} onChange={event => { setUserQuery(event.target.value); setUserPage(1); }} placeholder="Qidirish" /></div></div>
        <div className="admin-filter-row"><label>Hisob holati<select value={userStatus} onChange={e => { setUserStatus(e.target.value); setUserPage(1); }}><option value="all">Barcha hisoblar</option><option value="active">Faol hisoblar</option><option value="closed">Yopilgan hisoblar</option></select></label><label>Saralash<select value={userSort} onChange={e => { setUserSort(e.target.value); setUserPage(1); }}><option value="newest">Yangilar avval</option><option value="oldest">Eskilar avval</option><option value="name">Ism bo‘yicha</option></select></label><button className="admin-refresh" disabled={usersLoading} onClick={() => setRefresh(v => v + 1)}><RefreshCw size={17}/> Yangilash</button></div>
        {usersLoading && <p role="status">Foydalanuvchilar yuklanmoqda…</p>}
        <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Profil</th><th>Email</th><th>Faollik</th><th>Yozishmalar</th><th>Amallar</th></tr></thead><tbody>{users.map(user => <tr key={user.id} className={user.deletedAt ? 'admin-deleted-row' : ''}>
          <td><strong>{displayName(user)}</strong><span className="admin-subline">@{user.username}</span></td><td>{user.email}</td><td>{user.deletedAt ? 'Yopilgan' : new Intl.DateTimeFormat('uz-UZ', { dateStyle: 'medium' }).format(new Date(user.createdAt)) + ' dan'}<span className="admin-subline">{user.lastSeen ? 'Oxirgi faollik: ' + dateTime(user.lastSeen) : 'Faollik qayd etilmagan'} · {user.showActivity ? 'Ochiq' : 'Yopiq'}</span></td><td>{user._count.messages} xabar · {user._count.memberships} suhbat</td><td className="admin-actions">{!user.deletedAt && <><button className="admin-icon-action" aria-label={`${displayName(user)} profilini tahrirlash`} title="Profilni tahrirlash" onClick={() => startEdit(user)}><Pencil size={17}/></button>{user.email.toLowerCase() !== 'jumayevdev@gmail.com' && <button className="admin-icon-action danger" aria-label={`${displayName(user)} akkauntini yopish`} title="Akkauntni yopish" onClick={() => void closeAccount(user)} disabled={busy}><Trash2 size={17}/></button>}</>}</td>
        </tr>)}</tbody></table>{users.length === 0 && !usersLoading && <p className="admin-empty">Mos foydalanuvchi topilmadi.</p>}</div>
        <div className="admin-pager"><button onClick={() => setUserPage(value => Math.max(1, value - 1))} disabled={usersLoading || userPage <= 1}><ChevronLeft size={17}/> Oldingi</button><span>{userPage}-sahifa</span><button onClick={() => setUserPage(value => value + 1)} disabled={usersLoading || users.length < 12}>Keyingi <ChevronRight size={17}/></button></div>
      </>}
      {tab === 'conversations' && <>
        {!selectedConversation ? <><div className="admin-section-heading"><div><h2>Shaxsiy suhbatlar</h2><p>Ishtirokchilar va faollik. Xabar matni suhbatni ochganda ko‘rinadi.</p></div></div><div className="admin-conversation-list">{conversations.map(conversation => <button key={conversation.id} className="admin-conversation-item" onClick={() => void openConversation(conversation)}>
          <span className="admin-conversation-icon"><MessageCircleMore size={19}/></span><span className="admin-conversation-info"><strong>{conversation.members.map(member => `${member.user.deletedAt ? 'O‘chirilgan hisob' : displayName(member.user)} (@${member.user.username})`).join(' · ')}</strong><small>{conversation._count.messages} ta xabar · {conversation.messages[0] ? dateTime(conversation.messages[0].createdAt) : 'hali xabar yo‘q'}</small></span><Eye size={18}/>
        </button>)}{conversations.length === 0 && <p className="admin-empty">Suhbat yo‘q.</p>}</div><div className="admin-pager"><button onClick={() => setConversationPage(value => Math.max(1, value - 1))} disabled={conversationPage <= 1}><ChevronLeft size={17}/> Oldingi</button><span>{conversationPage}-sahifa</span><button onClick={() => setConversationPage(value => value + 1)} disabled={conversations.length < 30}>Keyingi <ChevronRight size={17}/></button></div></> : <>
          <div className="admin-section-heading"><div><button className="admin-text-button" onClick={() => setSelectedConversation(null)}><ArrowLeft size={17}/> Suhbatlar ro‘yxati</button><h2>{selectedConversation.members.map(member => displayName(member.user)).join(' va ')}</h2><p>{selectedConversation._count.messages} ta xabar · tarixni ko‘rish auditga yozildi</p></div><button className="admin-icon-action" aria-label="Suhbatni yopish" onClick={() => setSelectedConversation(null)}><X size={19}/></button></div>
          <div className="admin-message-list">{messageCursor && <button className="admin-load-older" disabled={busy} onClick={() => void loadOlderMessages()}>{busy ? 'Yuklanmoqda…' : 'Eski xabarlarni ko‘rsatish'}</button>}{messages.map(message => <article className="admin-message" key={message.id}><header><strong>{displayName(message.sender)} <span>@{message.sender.username}</span></strong><time>{dateTime(message.createdAt)}</time></header>{message.deletedAt ? <p className="admin-message-deleted">Xabar o‘chirilgan</p> : <p>{message.content}</p>}{message.replyTo && <small>Javob: {message.replyTo.deletedAt ? 'o‘chirilgan xabar' : message.replyTo.content}</small>}{message.attachment && <small>Ilova: {message.attachment.mime} · {Math.ceil(message.attachment.size / 1024)} KB</small>}</article>)}{messages.length === 0 && !busy && <p className="admin-empty">Bu suhbatda xabar yo‘q.</p>}</div>
        </>}
      </>}
      {tab === 'audit' && <><div className="admin-section-heading"><div><h2>Audit jurnali</h2><p>Admin amallarini turi bo‘yicha saralang. Har sahifada 12 ta yozuv.</p></div></div><div className="admin-filter-row"><label>Amal turi<select value={auditAction} onChange={e => { setAuditAction(e.target.value); setAuditPage(1); }}><option value="">Barcha amallar</option>{Object.entries(auditLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><button className="admin-refresh" disabled={panelLoading} onClick={() => setRefresh(v => v + 1)}><RefreshCw size={17}/> Yangilash</button></div>{panelLoading && <p role="status">Audit yuklanmoqda…</p>}{panelError && <p className="form-error" role="alert">{panelError}</p>}<div className="admin-audit-list">{audit.map(event => <article className="admin-audit-event" key={event.id}><span className="audit-dot"/><div><strong>{auditLabels[event.action] ?? event.action}</strong><small>{event.targetUserId ? `Foydalanuvchi: ${event.targetUserId}` : event.conversationId ? `Suhbat: ${event.conversationId}` : 'Admin panel'}</small></div><time>{dateTime(event.createdAt)}</time></article>)}{audit.length === 0 && !panelLoading && !panelError && <p className="admin-empty">Audit yozuvlari yo‘q.</p>}</div><div className="admin-pager"><button disabled={panelLoading || auditPage <= 1} onClick={() => setAuditPage(v => v - 1)}><ChevronLeft size={17}/> Oldingi</button><span>{auditPage}-sahifa</span><button disabled={panelLoading || audit.length < 12} onClick={() => setAuditPage(v => v + 1)}>Keyingi <ChevronRight size={17}/></button></div></>}
    </section>
    {editing && <div className="admin-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setEditing(null); }}><form className="admin-edit-modal" onSubmit={event => { event.preventDefault(); void saveUser(); }}><header><div><span className="eyebrow">AKKAUNT BOSHQARUVI</span><h2>Profilni tahrirlash</h2></div><button type="button" className="admin-icon-action" aria-label="Yopish" onClick={() => setEditing(null)}><X size={19}/></button></header><label>Username<input value={form.username} maxLength={24} onChange={event => setForm(current => ({ ...current, username: event.target.value.replace(/^@/, '').toLowerCase() }))}/><small>1–24 belgi. Avval ishlatilgan username qayta berilmaydi.</small></label><label>Ism<input value={form.firstName} maxLength={60} onChange={event => setForm(current => ({ ...current, firstName: event.target.value }))}/></label><label>Familiya<input value={form.lastName} maxLength={60} onChange={event => setForm(current => ({ ...current, lastName: event.target.value }))}/></label><footer><button type="button" className="admin-cancel" onClick={() => setEditing(null)}>Bekor qilish</button><button type="submit" className="admin-primary" disabled={busy}>{busy ? 'Saqlanmoqda…' : 'Saqlash'}</button></footer></form></div>}
    {notice && <div className="admin-toast" role="status">{notice}<button aria-label="Xabarni yopish" onClick={() => setNotice('')}><X size={17}/></button></div>}
  </main>;
}
