'use client';

import { FormEvent, KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { io, Socket } from 'socket.io-client';
import {
  ArrowLeft, ArrowRight, Check, CheckCheck, ChevronDown, CircleHelp, LogOut,
  Menu, MessageCircleMore, Moon, MoreVertical, Search, SendHorizontal,
  Pencil, Reply, Trash2, Settings, Smile, Sun, UserRound, X,
  ShieldCheck, UsersRound, Megaphone,
} from 'lucide-react';
import Avatar from './Avatar';
import WinterControl from './WinterControl';
import Link from 'next/link';
import { api, API_BASE, Channel, Conversation, Message, PublicSpace, User } from '../lib/api';
import { useTheme } from '../lib/useTheme';
import { formatLastSeen } from '../lib/presence';

const REACTIONS = ['👍','❤️','😂','🔥','😮','😢'];
const USERNAME_PATTERN = /^[a-z0-9_]{5,24}$/;
type UsernameAvailability = 'current' | 'checking' | 'available' | 'taken' | 'invalid' | 'unavailable';
type ReactionEvent = { messageId: string; conversationId: string; userId: string; emoji: string | null };
type SendAck = { ok: boolean; message?: Message; error?: string };
type GroupInvite = { id: string; conversation: { name: string | null; description: string; creator: { username: string; firstName: string; lastName: string } | null } };
const dateTime = (value: string) => new Intl.DateTimeFormat('uz-UZ', { hour: '2-digit', minute: '2-digit' }).format(new Date(value));
const shortDate = (value: string) => {
  const date = new Date(value);
  if (date.toDateString() === new Date().toDateString()) return dateTime(value);
  return new Intl.DateTimeFormat('uz-UZ', { day: '2-digit', month: 'short' }).format(date);
};
const nameOf = (user: User | null) => user ? `${user.firstName} ${user.lastName}`.trim() || user.username : 'Foydalanuvchi';
const getError = (error: unknown) => error instanceof Error ? error.message : 'Xatolik yuz berdi';

function MessageStatus({ message }: { message: Message }) {
  if (message.localState === 'sending') return <span className="status-symbol" title="Yuborilmoqda">◷</span>;
  if (message.localState === 'failed') return <span className="status-error" title="Yuborilmadi">!</span>;
  const read = message.receipts.some(receipt => receipt.readAt);
  const delivered = message.receipts.some(receipt => receipt.deliveredAt);
  return read || delivered
    ? <CheckCheck size={15} className={read ? 'check-read' : 'check-delivered'} aria-label={read ? 'O‘qildi' : 'Yetkazildi'} />
    : <Check size={15} aria-label="Yuborildi" />;
}

export default function Messenger() {
  const router = useRouter();
  const [me, setMe] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [workspaceMode, setWorkspaceMode] = useState<'DIRECT' | 'GROUP' | 'CHANNEL'>('DIRECT');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [search, setSearch] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const profileDialog = useRef<HTMLDialogElement>(null);
  const groupDialog = useRef<HTMLDialogElement>(null);
  const channelDialog = useRef<HTMLDialogElement>(null);
  const spaceDialog = useRef<HTMLDialogElement>(null);
  const spacePreviewDialog = useRef<HTMLDialogElement>(null);
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [spaceResults, setSpaceResults] = useState<PublicSpace[]>([]);
  const [spacePreview, setSpacePreview] = useState<PublicSpace | null>(null);
  const [searching, setSearching] = useState(false);
  const [messageSearchOpen, setMessageSearchOpen] = useState(false);
  const [messageQuery, setMessageQuery] = useState('');
  const [messageResults, setMessageResults] = useState<Message[]>([]);
  const [messageSearchBusy, setMessageSearchBusy] = useState(false);
  const [messageSearchError, setMessageSearchError] = useState('');
  const [searchRevision, setSearchRevision] = useState(0);
  const [reactionPicker, setReactionPicker] = useState<string | null>(null);
  const [reactionBusy, setReactionBusy] = useState(false);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [connected, setConnected] = useState(false);
  const [typing, setTyping] = useState<Record<string, boolean>>({});
  const [online, setOnline] = useState<Record<string, boolean>>({});
  const [lastSeen, setLastSeen] = useState<Record<string, string | null>>({});
  const [invites, setInvites] = useState<GroupInvite[]>([]);
  const [invitePage, setInvitePage] = useState(1);
  const [invitesOpen, setInvitesOpen] = useState(false);
  const [inviteBusy, setInviteBusy] = useState<string | null>(null);
  const { theme, setTheme } = useTheme();
  const [awayFromBottom, setAwayFromBottom] = useState(false);
  const followBottom = useRef(true);
  const composerInput = useRef<HTMLTextAreaElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const menuContainer = useRef<HTMLDivElement>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const [channelOpen, setChannelOpen] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupDescription, setGroupDescription] = useState('');
  const [groupPublic, setGroupPublic] = useState(false);
  const [groupUsername, setGroupUsername] = useState('');
  const [inviteSpaceId, setInviteSpaceId] = useState<string | null>(null);
  const [groupSearch, setGroupSearch] = useState('');
  const [groupSearchResults, setGroupSearchResults] = useState<User[]>([]);
  const [groupMembers, setGroupMembers] = useState<User[]>([]);
  const [channelName, setChannelName] = useState('');
  const [channelDescription, setChannelDescription] = useState('');
  const [channelPublic, setChannelPublic] = useState(true);
  const [channelUsername, setChannelUsername] = useState('');
  const [spaceSettings, setSpaceSettings] = useState<{ id: string; isPublic: boolean; username: string } | null>(null);
  const [communityBusy, setCommunityBusy] = useState(false);
  const [profile, setProfile] = useState({ username: '', firstName: '', lastName: '', bio: '', showActivity: false });
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [usernameAvailability, setUsernameAvailability] = useState<UsernameAvailability>('current');
  const [menuOpen, setMenuOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const socketRef = useRef<Socket | null>(null);
  const activeRef = useRef<string | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const peerTypingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSent = useRef(0);
  const fetchingId = useRef(0);
  const conversationsRequest = useRef(0);
  const requestedConversation = useRef<string | null>(null);
  const messagesArea = useRef<HTMLDivElement>(null);
  const restoringScroll = useRef<{height:number; top:number} | null>(null);
  const drafts = useRef(new Map<string, { text: string; replyTo: Message | null }>());
  const stashDraft = useCallback(() => {
    const id = activeRef.current;
    if (!id) return;
    if (!editing && (text.trim() || replyTo)) drafts.current.set(id, { text, replyTo });
    else drafts.current.delete(id);
  }, [text, replyTo, editing]);
  const closeChat = useCallback(() => {
    stashDraft(); setActiveId(null); activeRef.current = null;
    setText(''); setReplyTo(null); setEditing(null);
  }, [stashDraft]);
  const activeConversation = conversations.find(c => c.id === activeId);
  const peer = activeConversation?.peer ?? null;
  const usernameCandidate = profile.username.trim().toLowerCase();
  const usernameIsCurrent = !!me && usernameCandidate === me.username;
  const usernameIsShortLegacy = usernameIsCurrent && (me?.username.length ?? 0) < 5;

  useEffect(() => {
    if (!me) return;
    const candidate = profile.username.trim().toLowerCase();
    if (candidate === me.username) { setUsernameAvailability('current'); return; }
    if (!USERNAME_PATTERN.test(candidate)) { setUsernameAvailability('invalid'); return; }
    setUsernameAvailability('checking');
    let cancelled = false;
    const timer = setTimeout(() => {
      api<{ available: boolean }>(`/api/users/username-availability?username=${encodeURIComponent(candidate)}`)
        .then(result => { if (!cancelled) setUsernameAvailability(result.available ? 'available' : 'taken'); })
        .catch(() => { if (!cancelled) setUsernameAvailability('unavailable'); });
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [me, profile.username]);

  useEffect(() => {
    api<{ user: User }>('/api/auth/me').then(({ user }) => {
      setMe(user);
      requestedConversation.current = new URLSearchParams(window.location.search).get('conversation');
      setProfile({ username: user.username, firstName: user.firstName, lastName: user.lastName, bio: user.bio, showActivity: user.showActivity === true });
    }).catch(() => router.replace('/login')).finally(() => setLoading(false));
  }, [router]);

  useEffect(() => {
    const input = composerInput.current;
    if (input) { input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 160)}px`; }
  }, [text, activeId]);
  useEffect(() => {
    if (!menuOpen) return;
    menuContainer.current?.querySelector('button')?.focus();
    const dismiss = (event: KeyboardEvent | globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') { setMenuOpen(false); menuButton.current?.focus(); }
    };
    const outside = (event: PointerEvent) => {
      if (!menuContainer.current?.contains(event.target as Node) && !menuButton.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('keydown', dismiss);
    document.addEventListener('pointerdown', outside);
    return () => { document.removeEventListener('keydown', dismiss); document.removeEventListener('pointerdown', outside); };
  }, [menuOpen]);
  useEffect(() => { activeRef.current = activeId; }, [activeId]);
  useEffect(() => {
    if (profileOpen) { setProfileError(''); profileDialog.current?.showModal(); }
    else profileDialog.current?.close();
  }, [profileOpen]);
  useEffect(() => { if (groupOpen) groupDialog.current?.showModal(); else groupDialog.current?.close(); }, [groupOpen]);
  useEffect(() => { if (channelOpen) channelDialog.current?.showModal(); else channelDialog.current?.close(); }, [channelOpen]);
  useEffect(() => { if (spaceSettings) spaceDialog.current?.showModal(); else spaceDialog.current?.close(); }, [!!spaceSettings]);
  useEffect(() => { if (spacePreview) spacePreviewDialog.current?.showModal(); else spacePreviewDialog.current?.close(); }, [!!spacePreview]);
  const focusSearch = useCallback(() => {
    setWorkspaceMode('DIRECT'); setInvitesOpen(false);
    if (window.matchMedia('(max-width: 760px)').matches) closeChat();
    requestAnimationFrame(() => searchInput.current?.focus());
  }, [closeChat]);
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
        event.preventDefault(); focusSearch();
      }
      if (event.key === 'Escape') {
        const menu = document.querySelector<HTMLDetailsElement>('.chat-menu[open]');
        if (menu) { menu.open = false; menu.querySelector('summary')?.focus(); }
      }
    };
    const onPointer = (event: PointerEvent) => {
      const menu = document.querySelector<HTMLDetailsElement>('.chat-menu[open]');
      if (menu && !menu.contains(event.target as Node)) menu.open = false;
    };
    document.addEventListener('keydown', onKey); document.addEventListener('pointerdown', onPointer);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onPointer); };
  }, [focusSearch]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 4500);
    return () => clearTimeout(timer);
  }, [notice]);

  const refreshConversations = useCallback(async () => {
    const requestId = ++conversationsRequest.current;
    try { const result = await api<Conversation[]>('/api/conversations'); if (requestId === conversationsRequest.current) setConversations(result); }
    catch (error) { setNotice(getError(error)); }
  }, []);
  const refreshInvites = useCallback(async (page: number) => {
    try { setInvites(await api<GroupInvite[]>(`/api/group-invites?page=${page}`)); }
    catch { /* Keep the last successful list during a temporary network outage. */ }
  }, []);
  useEffect(() => {
    if (!me) return;
    void refreshInvites(invitePage);
    const timer = setInterval(() => void refreshInvites(invitePage), 30_000);
    const onFocus = () => void refreshInvites(invitePage);
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [me, invitePage, refreshInvites]);
  const respondInvite = async (id: string, accept: boolean) => {
    if (inviteBusy) return;
    setInviteBusy(id);
    try {
      await api(`/api/group-invites/${encodeURIComponent(id)}/respond`, { method: 'POST', body: JSON.stringify({ accept }) });
      setInvitePage(1); await refreshInvites(1);
      if (accept) await refreshConversations();
      setNotice(accept ? 'Guruhga qo‘shildingiz.' : 'Taklif rad etildi.');
    } catch (error) { setNotice(getError(error)); }
    finally { setInviteBusy(null); }
  };
  const refreshChannels = useCallback(async () => {
    try { setChannels(await api<Channel[]>('/api/channels?page=1')); }
    catch (error) { setNotice(getError(error)); }
  }, []);
  useEffect(() => { if (workspaceMode === 'CHANNEL' && me) void refreshChannels(); }, [workspaceMode, me, refreshChannels]);
  useEffect(() => {
    if (!groupOpen || groupSearch.trim().length < 2) { setGroupSearchResults([]); return; }
    const controller = new AbortController();
    const timer = setTimeout(() => api<User[]>(`/api/users/search?q=${encodeURIComponent(groupSearch.trim())}`, { signal: controller.signal })
      .then(results => { if (!controller.signal.aborted) setGroupSearchResults(results); })
      .catch(error => { if (!controller.signal.aborted) setNotice(getError(error)); }), 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [groupOpen, groupSearch]);

  const markRead = useCallback((items: Message[], userId: string) => {
    const socket = socketRef.current;
    if (!socket?.connected) return;
    for (const message of items) if (message.senderId !== userId) {
      const receipt = message.receipts.find(r => r.userId === userId);
      if (!receipt?.readAt && document.visibilityState === 'visible') socket.emit('message:read', { messageId: message.id });
      else if (!receipt?.deliveredAt) socket.emit('message:delivered', { messageId: message.id });
    }
  }, []);

  const loadMessages = useCallback(async (id: string, userId: string) => {
    const requestId = ++fetchingId.current;
    setLoadingMessages(true);
    try {
      const response = await api<{ messages: Message[]; nextCursor: string | null }>(`/api/conversations/${id}/messages`);
      if (requestId !== fetchingId.current || activeRef.current !== id) return;
      setMessages(previous => {
        const fetched = new Set(response.messages.map(m => m.id));
        const clients = new Set(response.messages.map(m => m.senderId + ':' + m.clientId));
        const latest = response.messages.at(-1)?.createdAt ?? '';
        return [...response.messages, ...previous.filter(m => m.conversationId === id && !fetched.has(m.id) && !clients.has(m.senderId + ':' + m.clientId) && (m.localState || m.createdAt >= latest))];
      });
      setNextCursor(response.nextCursor);
      markRead(response.messages, userId);
      refreshConversations();
    } catch (error) { setNotice(getError(error)); }
    finally { if (requestId === fetchingId.current) setLoadingMessages(false); }
  }, [markRead, refreshConversations]);

  useEffect(() => {
    if (!me) return;
    let disposed = false;
    const socket = io(`${API_BASE}/chat`, { withCredentials: true, transports: ['websocket', 'polling'], reconnection: true });
    socketRef.current = socket;
    socket.on('connect', () => {
      if (disposed) return;
      setConnected(true);
      setSearchRevision(n => n + 1);
      refreshConversations();
      if (activeRef.current) loadMessages(activeRef.current, me.id);
    });
    socket.on('disconnect', () => { setConnected(false); setOnline({}); setLastSeen({}); setTyping({}); });
    socket.on('presence:snapshot', (presence: Record<string, boolean>) => setOnline(presence));
    socket.on('connect_error', () => setConnected(false));
    socket.on('conversation:update', () => refreshConversations());
    socket.on('message:new', (message: Message) => {
      if (disposed) return;
      if (activeRef.current === message.conversationId) {
        setSearchRevision(n => n + 1);
        setMessages(previous => {
          const index = previous.findIndex(m => m.id === message.id || (m.clientId === message.clientId && m.senderId === message.senderId));
          if (index >= 0) return previous.map((m, at) => at === index ? message : m);
          return [...previous, message];
        });
        if (message.senderId !== me.id) {
          socket.emit(document.visibilityState === 'visible' ? 'message:read' : 'message:delivered', { messageId: message.id });
        }
      } else if (message.senderId !== me.id) {
        socket.emit('message:delivered', { messageId: message.id });
      }
      refreshConversations();
    });
    socket.on('message:updated', (updated: Message) => {
      if (activeRef.current !== updated.conversationId) return;
      setSearchRevision(n => n + 1);
      setMessageResults(current => current.filter(m => m.id !== updated.id));
      setMessages(previous => previous.map(m => m.id === updated.id ? updated : m.replyTo?.id === updated.id
        ? {...m, replyTo: {id: updated.id, senderId: updated.senderId, content: updated.content, deletedAt: updated.deletedAt}} : m));
      setReplyTo(current => current?.id === updated.id ? updated.deletedAt ? null : updated : current);
    });
    socket.on('message:reaction', (event: ReactionEvent) => {
      if (activeRef.current !== event.conversationId) return;
      setMessages(current => current.map(m => m.id === event.messageId && !m.deletedAt ? {
        ...m, reactions: [...m.reactions.filter(r => r.userId !== event.userId),
          ...(event.emoji ? [{userId: event.userId, emoji: event.emoji}] : [])],
      } : m));
    });
    socket.on('message:receipt', (receipt: { messageId: string; userId: string; kind: 'read' | 'delivered' }) => {
      setMessages(previous => previous.map(m => m.id === receipt.messageId ? {
        ...m,
        receipts: m.receipts.map(r => r.userId === receipt.userId ? {
          ...r, deliveredAt: r.deliveredAt ?? new Date().toISOString(),
          ...(receipt.kind === 'read' ? { readAt: new Date().toISOString() } : {}),
        } : r),
      } : m));
    });
    socket.on('typing:update', ({ conversationId, typing: isTyping }: { conversationId: string; typing: boolean }) => {
      setTyping(current => ({ ...current, [conversationId]: isTyping }));
      if (peerTypingTimer.current) clearTimeout(peerTypingTimer.current);
      if (isTyping) peerTypingTimer.current = setTimeout(() => setTyping(current => ({ ...current, [conversationId]: false })), 2500);
    });
    socket.on('presence:update', ({ userId, online: isOnline, lastSeen: seenAt }: { userId: string; online: boolean; lastSeen?: string }) => {
      setOnline(current => ({ ...current, [userId]: isOnline }));
      if (seenAt === null) setLastSeen(current => ({ ...current, [userId]: null }));
      else if (seenAt) setLastSeen(current => !current[userId] || seenAt > current[userId] ? { ...current, [userId]: seenAt } : current);
    });
    refreshConversations();
    return () => {
      disposed = true;
      socket.disconnect(); socketRef.current = null;
      if (typingTimer.current) clearTimeout(typingTimer.current);
      if (peerTypingTimer.current) clearTimeout(peerTypingTimer.current);
    };
  }, [me, refreshConversations, loadMessages]);

  useEffect(() => {
    if (search.trim().length < 2) { setSearchResults([]); setSpaceResults([]); setSearching(false); return; }
    setSearchResults([]); setSpaceResults([]); setSearching(true);
    const ctrl = new AbortController();
    const timeout = setTimeout(() => {
      api<User[]>(`/api/users/search?q=${encodeURIComponent(search.trim())}`, { signal: ctrl.signal })
        .then(results => { if (!ctrl.signal.aborted) setSearchResults(results); })
        .catch(error => { if (!ctrl.signal.aborted) setNotice(getError(error)); })
        .finally(() => { if (!ctrl.signal.aborted) setSearching(false); });
      api<PublicSpace[]>(`/api/spaces/search?q=${encodeURIComponent(search.trim())}`, { signal: ctrl.signal })
        .then(results => { if (!ctrl.signal.aborted) setSpaceResults(results); })
        .catch(() => { if (!ctrl.signal.aborted) setSpaceResults([]); });
    }, 300);
    return () => { clearTimeout(timeout); ctrl.abort(); };
  }, [search]);

  useEffect(() => {
    if (!messageSearchOpen || !activeId || messageQuery.trim().length < 2) {
      setMessageResults([]); setMessageSearchBusy(false); setMessageSearchError(''); return;
    }
    const ctrl = new AbortController();
    setMessageSearchBusy(true); setMessageSearchError('');
    const timeout = setTimeout(() => {
      api<Message[]>(`/api/conversations/${activeId}/messages/search?q=${encodeURIComponent(messageQuery.trim())}`, { signal: ctrl.signal })
        .then(results => { if (!ctrl.signal.aborted) setMessageResults(results); })
        .catch(error => { if (!ctrl.signal.aborted) { setMessageResults([]); setMessageSearchError(getError(error)); } })
        .finally(() => { if (!ctrl.signal.aborted) setMessageSearchBusy(false); });
    }, 250);
    return () => { clearTimeout(timeout); ctrl.abort(); };
  }, [activeId, messageSearchOpen, messageQuery, searchRevision]);

  useEffect(() => {
    if (restoringScroll.current && messagesArea.current) {
      const {height, top} = restoringScroll.current;
      messagesArea.current.scrollTop = top + messagesArea.current.scrollHeight - height;
      restoringScroll.current = null;
    } else if (followBottom.current) listEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
  }, [messages.length, activeId]);
  useEffect(() => {
    if (!me) return;
    const listener = () => { if (document.visibilityState === 'visible' && activeRef.current) loadMessages(activeRef.current, me.id); };
    document.addEventListener('visibilitychange', listener);
    return () => document.removeEventListener('visibilitychange', listener);
  }, [me, loadMessages]);

  const selectChat = useCallback((id: string) => {
    if (activeRef.current === id) return;
    stashDraft();
    if (activeRef.current) socketRef.current?.emit('typing:update', {conversationId: activeRef.current, typing: false});
    if (typingTimer.current) clearTimeout(typingTimer.current);
    followBottom.current = true; setAwayFromBottom(false);
    setActiveId(id); activeRef.current = id;
    setNextCursor(null);
    setMessageSearchOpen(false); setMessageQuery(''); setMessageResults([]); setReactionPicker(null);
    const draft = drafts.current.get(id);
    setSearch(''); setText(draft?.text ?? ''); setMessages([]); setReplyTo(draft?.replyTo ?? null); setEditing(null); setActionBusy(false);
    if (me) loadMessages(id, me.id);
  }, [loadMessages, me, stashDraft]);

  const createGroup = async (event: FormEvent) => {
    event.preventDefault();
    if (communityBusy) return;
    setCommunityBusy(true);
    try {
      if (inviteSpaceId) {
        const result = await api<{ invited: number }>(`/api/spaces/${inviteSpaceId}/invite`, { method: 'POST', body: JSON.stringify({ userIds: groupMembers.map(user => user.id) }) });
        setInviteSpaceId(null); setGroupOpen(false); setGroupSearch(''); setGroupMembers([]);
        setNotice(`${result.invited} ta taklif yuborildi.`); return;
      }
      const result = await api<{ id: string }>('/api/groups', { method: 'POST', body: JSON.stringify({ name: groupName, description: groupDescription, userIds: groupMembers.map(user => user.id), isPublic: groupPublic, username: groupPublic ? groupUsername : '' }) });
      setGroupOpen(false); setGroupName(''); setGroupDescription(''); setGroupSearch(''); setGroupMembers([]);
      setGroupPublic(false); setGroupUsername('');
      setWorkspaceMode('GROUP'); await refreshConversations(); selectChat(result.id);
    } catch (error) { setNotice(getError(error)); }
    finally { setCommunityBusy(false); }
  };

  const createChannel = async (event: FormEvent) => {
    event.preventDefault();
    if (communityBusy) return;
    setCommunityBusy(true);
    try {
      const result = await api<{ id: string }>('/api/channels', { method: 'POST', body: JSON.stringify({ name: channelName, description: channelDescription, isPublic: channelPublic, username: channelPublic ? channelUsername : '' }) });
      setChannelOpen(false); setChannelName(''); setChannelDescription('');
      setChannelPublic(true); setChannelUsername('');
      await refreshConversations(); setWorkspaceMode('CHANNEL'); selectChat(result.id);
    } catch (error) { setNotice(getError(error)); }
    finally { setCommunityBusy(false); }
  };

  const saveSpaceSettings = async (event: FormEvent) => {
    event.preventDefault();
    if (!spaceSettings || communityBusy) return;
    setCommunityBusy(true);
    try {
      await api(`/api/spaces/${spaceSettings.id}`, { method: 'PATCH', body: JSON.stringify({ isPublic: spaceSettings.isPublic, ...(spaceSettings.isPublic ? { username: spaceSettings.username } : {}) }) });
      setSpaceSettings(null); await refreshConversations(); setNotice('Guruh yoki kanal sozlamalari saqlandi.');
    } catch (error) { setNotice(getError(error)); }
    finally { setCommunityBusy(false); }
  };

  const joinPublicSpace = async (space: PublicSpace) => {
    if (communityBusy) return;
    setCommunityBusy(true);
    try {
      await api(`/api/spaces/${space.id}/join`, { method: 'POST', body: '{}' });
      await refreshConversations(); setWorkspaceMode(space.type); setSearch(''); selectChat(space.id);
    } catch (error) { setNotice(getError(error)); }
    finally { setCommunityBusy(false); }
  };

  const joinChannel = async (channel: Channel) => {
    setCommunityBusy(true);
    try {
      await api(`/api/channels/${channel.id}/join`, { method: 'POST', body: '{}' });
      await refreshChannels(); await refreshConversations(); selectChat(channel.id);
    } catch (error) { setNotice(getError(error)); }
    finally { setCommunityBusy(false); }
  };

  const leaveCommunity = async (conversation: Conversation) => {
    if (!window.confirm(`${conversation.name ?? 'Suhbat'}dan chiqasizmi?`)) return;
    setCommunityBusy(true);
    try {
      await api(`/api/conversations/${conversation.id}/leave`, { method: 'POST', body: '{}' });
      if (activeRef.current === conversation.id) { setActiveId(null); activeRef.current = null; }
      await refreshConversations(); await refreshChannels();
    } catch (error) { setNotice(getError(error)); }
    finally { setCommunityBusy(false); }
  };

  useEffect(() => {
    const id = requestedConversation.current;
    if (!me || !id || !conversations.some(conversation => conversation.id === id)) return;
    requestedConversation.current = null;
    selectChat(id);
    window.history.replaceState(null, '', '/chat');
  }, [conversations, me, selectChat]);

  const changeMessage = async (message: Message, action: 'edit' | 'delete') => {
    const socket = socketRef.current;
    if (!socket?.connected || actionBusy) return;
    if (action === 'delete' && !window.confirm('Bu xabar hamma uchun o‘chirilsinmi?')) return;
    const id = activeRef.current;
    setActionBusy(true);
    try {
      const result: SendAck = await socket.timeout(10000).emitWithAck(`message:${action}`, {messageId: message.id, content: text});
      if (!result.ok) throw new Error(result.error ?? 'Xatolik yuz berdi');
      if (activeRef.current === id && action === 'edit') { setEditing(null); setText(''); }
    } catch (error) { setNotice(getError(error)); }
    finally { setActionBusy(false); }
  };

  const reactTo = async (message: Message, emoji: string) => {
    const socket = socketRef.current;
    if (!socket?.connected || reactionBusy || !me) return;
    setReactionBusy(true);
    try {
      const result: SendAck = await socket.timeout(10000).emitWithAck('message:reaction', {
        messageId: message.id, emoji: message.reactions.some(r => r.userId === me.id && r.emoji === emoji) ? null : emoji,
      });
      if (!result.ok) throw new Error(result.error ?? 'Reaksiya saqlanmadi');
      setReactionPicker(null);
    } catch (error) { setNotice(getError(error)); }
    finally { setReactionBusy(false); }
  };

  const transmit = (message: Message) => {
    const socket = socketRef.current;
    if (!socket?.connected || !me) { setNotice('Aloqa uzilgan. Ulanishni kuting.'); return; }
    setMessages(previous => previous.map(m => m.clientId === message.clientId && m.senderId === me.id ? { ...m, localState: 'sending' } : m));
    socket.timeout(10000).emit('message:send', { conversationId: message.conversationId, clientId: message.clientId, content: message.content, replyToId: message.replyToId },
      (error: Error | null, result?: SendAck) => {
        if (activeRef.current !== message.conversationId) return;
        if (error || !result?.ok || !result.message) {
          setMessages(previous => previous.map(m => m.clientId === message.clientId && m.localState === 'sending' ? { ...m, localState: 'failed' } : m));
          setNotice(result?.error ?? 'Xabar yuborilmadi. Qayta urinib ko‘ring.');
          return;
        }
        const persisted = result.message;
        setMessages(previous => previous.map(m => m.clientId === message.clientId && m.senderId === me.id ? persisted : m));
        refreshConversations();
      });
  };

  const send = (event?: FormEvent) => {
    event?.preventDefault();
    if (!activeId || !me || !text.trim() || actionBusy) return;
    if (activeConversation?.type === 'CHANNEL' && activeConversation.createdById !== me.id) { setNotice('Kanalga faqat egasi post joylay oladi.'); return; }
    if (editing) { void changeMessage(editing, 'edit'); return; }
    const socket = socketRef.current;
    if (!socket?.connected) { setNotice('Aloqa uzilgan. Ulanishni kuting.'); return; }
    const content = text.trim();
    followBottom.current = true; setAwayFromBottom(false);
    const clientId = crypto.randomUUID();
    const optimistic: Message = {
      id: clientId, clientId, conversationId: activeId, senderId: me.id,
      content, replyToId: replyTo?.id ?? null, replyTo: replyTo ? {id: replyTo.id, senderId: replyTo.senderId, content: replyTo.content, deletedAt: replyTo.deletedAt} : null, createdAt: new Date().toISOString(), receipts: [], reactions: [], editedAt: null, deletedAt: null, localState: 'sending',
    };
    setText(''); setReplyTo(null); setMessages(previous => [...previous, optimistic]);
    socket.emit('typing:update', { conversationId: activeId, typing: false });
    transmit(optimistic);
  };

  const typingChanged = (value: string) => {
    setText(value);
    if (!activeId) return;
    const socket = socketRef.current;
    const now = Date.now();
    if (socket?.connected && now - lastTypingSent.current > 900) {
      socket.emit('typing:update', { conversationId: activeId, typing: true });
      lastTypingSent.current = now;
    }
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => socket?.emit('typing:update', { conversationId: activeId, typing: false }), 1300);
  };

  const keyboard = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (window.matchMedia('(pointer: coarse)').matches) return;
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(); }
  };

  const loadOlder = async () => {
    if (!activeId || !nextCursor || !me || loadingOlder) return;
    const conversationId = activeId;
    setLoadingOlder(true);
    try {
      const page = await api<{ messages: Message[]; nextCursor: string | null }>(`/api/conversations/${activeId}/messages?before=${encodeURIComponent(nextCursor)}`);
      if (activeRef.current !== conversationId) return;
      if (messagesArea.current) restoringScroll.current = {height: messagesArea.current.scrollHeight, top: messagesArea.current.scrollTop};
      setMessages(previous => [...page.messages.filter(m => !previous.some(p => p.id === m.id)), ...previous]);
      setNextCursor(page.nextCursor);
      markRead(page.messages, me.id);
    } catch (error) { setNotice(getError(error)); } finally { setLoadingOlder(false); }
  };

  const logout = async () => {
    try { await api('/api/auth/logout', { method: 'POST', body: '{}' }); }
    catch (error) { setNotice(getError(error)); return; }
    socketRef.current?.disconnect();
    router.replace('/login');
  };

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault(); setProfileError('');
    if (!usernameIsCurrent && !USERNAME_PATTERN.test(usernameCandidate)) {
      setUsernameAvailability('invalid');
      setProfileError('Username 5–24 ta lotin harfi, raqam yoki pastki chiziqdan iborat bo‘lsin.');
      return;
    }
    if (usernameAvailability === 'checking' || usernameAvailability === 'taken') return;
    setProfileBusy(true);
    try {
      const updated = await api<User>('/api/users/me', { method: 'PATCH', body: JSON.stringify(profile) });
      setMe(previous => ({ ...previous!, ...updated }));
      setProfile({ username: updated.username, firstName: updated.firstName, lastName: updated.lastName, bio: updated.bio, showActivity: updated.showActivity === true });
      setProfileOpen(false); setNotice('Profil saqlandi.');
    } catch (error) { setProfileError(getError(error)); }
    finally { setProfileBusy(false); }
  };

  if (loading || !me) return <div className="boot-screen"><div className="brand-symbol"><MessageCircleMore /></div><p>Uzbekgram yuklanmoqda...</p></div>;

  const usernameStatusText: Record<UsernameAvailability, string> = {
    current: usernameIsShortLegacy ? 'Eski username saqlanadi. Yangisini tanlasangiz, kamida 5 belgi kiriting.' : 'Bu username sizniki.',
    checking: 'Username tekshirilmoqda…',
    available: 'Bu username bo‘sh.',
    taken: 'Bu username band. Boshqasini tanlang.',
    invalid: '5–24 belgi: lotin harflari, raqam yoki pastki chiziq (_).',
    unavailable: 'Username’ni tekshirib bo‘lmadi. Saqlashda server qayta tekshiradi.',
  };
  const usernameServerError = profileError.startsWith('Bu username band');
  const visibleConversations = conversations.filter(conv => conv.type === workspaceMode && (!unreadOnly || conv.unreadCount > 0));
  const activeTitle = activeConversation?.type === 'DIRECT' || !activeConversation
    ? nameOf(peer)
    : activeConversation.name || (activeConversation.type === 'CHANNEL' ? 'Kanal' : 'Guruh');
  const contactInfo = <><strong>{activeTitle}</strong><span className={typing[activeId ?? ''] ? 'typing-label' : ''}>{typing[activeId ?? ''] ? 'yozmoqda...' : activeConversation?.type === 'DIRECT' ? peer && online[peer.id] ? 'Tarmoqda' : !connected ? 'Qayta ulanmoqda...' : peer ? formatLastSeen(lastSeen[peer.id] === null ? null : lastSeen[peer.id] ?? peer.lastSeen) ?? `@${peer.username}` : '' : activeConversation?.type === 'CHANNEL' ? `${activeConversation.memberCount} kuzatuvchi · ${activeConversation.isOwner ? 'egasi siz' : 'postlarni egasi joylaydi'}` : `${activeConversation?.memberCount ?? 0} a’zo`}</span></>;

  return <main className={`messenger theme-${theme} ${activeId ? 'has-chat' : ''}`}>
    <aside className="sidebar">
      <div className="sidebar-header">
        <div className="side-logo"><img src="/brand.png" width="36" height="36" alt="" /><span>Uzbekgram</span></div>
        <WinterControl />
        <button className="icon-btn header-theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} title="Mavzuni almashtirish" aria-label="Mavzuni almashtirish">{theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}</button>
        <button ref={menuButton} className="icon-btn" onClick={() => setMenuOpen(!menuOpen)} title="Menyu" aria-label="Menyu" aria-expanded={menuOpen} aria-controls="account-menu"><Menu size={22} /></button>
        {menuOpen && <div ref={menuContainer} id="account-menu" className="dropdown-menu" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false); }}>
          <button onClick={() => { setProfileOpen(true); setMenuOpen(false); }}><UserRound size={17} /> Mening profilim</button>
          <button onClick={() => { setGroupOpen(true); setMenuOpen(false); }}><UsersRound size={17} /> Guruh yaratish</button>
          <button onClick={() => { setChannelOpen(true); setMenuOpen(false); }}><Megaphone size={17} /> Kanal yaratish</button>
          <button onClick={() => { setTheme(theme === 'dark' ? 'light' : 'dark'); setMenuOpen(false); }}><Settings size={17} /> Mavzuni o‘zgartirish</button>
          <Link href="/privacy" onClick={() => setMenuOpen(false)}><ShieldCheck size={17} /> Xabarlar maxfiyligi</Link>
          {me.email?.toLowerCase() === 'jumayevdev@gmail.com' && <button onClick={() => router.push('/admin')}><ShieldCheck size={17} /> Admin panel</button>}
          <button onClick={() => { setMenuOpen(false); logout(); }}><LogOut size={17} /> Chiqish</button>
        </div>}
      </div>
      <div className="inbox-heading"><div><span className="eyebrow">XABARLAR</span><h1>Suhbatlar</h1></div><button className="new-chat" aria-label="Yangi suhbat" onClick={focusSearch}><Pencil size={17}/> <span>Yangi</span></button></div>
      <div className="search-wrap"><Search size={19} /><input ref={searchInput} aria-label="Foydalanuvchilarni qidirish" aria-keyshortcuts="Control+k Meta+k" value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setSearch(''); }} placeholder="Ism yoki username qidiring" />{search ? <button aria-label="Qidiruvni tozalash" onClick={() => setSearch('')}><X size={15} /></button> : <kbd aria-hidden="true">Ctrl K</kbd>}</div>
      <div className="workspace-tabs" aria-label="Suhbat turi"><button aria-pressed={workspaceMode === 'DIRECT'} onClick={() => { setWorkspaceMode('DIRECT'); setSearch(''); setUnreadOnly(false); }}>Shaxsiy</button><button aria-pressed={workspaceMode === 'GROUP'} onClick={() => { setWorkspaceMode('GROUP'); setSearch(''); setUnreadOnly(false); }}>Guruhlar</button><button aria-pressed={workspaceMode === 'CHANNEL'} onClick={() => { setWorkspaceMode('CHANNEL'); setSearch(''); setUnreadOnly(false); }}>Kanallar</button></div>
      <div className="invite-section">
        <button className="invite-toggle" aria-expanded={invitesOpen} onClick={() => { setInvitesOpen(!invitesOpen); setInvitePage(1); }}><UsersRound size={17}/> Guruh va kanal takliflari {invites.length > 0 && <span>{invites.length}{invites.length === 12 ? '+' : ''}</span>}</button>
        {invitesOpen && <div className="invite-panel" role="region" aria-label="Guruh va kanal takliflari">
          {!invites.length && <p>Hozircha guruh takliflari yo‘q.</p>}
          {invites.map(invite => <article className="invite-card" key={invite.id}>
            <strong>{invite.conversation.name || 'Guruh'}</strong>
            <small>{invite.conversation.creator ? `@${invite.conversation.creator.username} taklif qildi` : 'Guruh taklifi'}</small>
            {invite.conversation.description && <p>{invite.conversation.description}</p>}
            <div><button disabled={!!inviteBusy} onClick={() => void respondInvite(invite.id, true)}>Qabul qilish</button><button disabled={!!inviteBusy} onClick={() => void respondInvite(invite.id, false)}>Rad etish</button></div>
          </article>)}
          <div className="invite-pages"><button disabled={invitePage === 1} onClick={() => setInvitePage(p => p - 1)}>Oldingi</button><span>{invitePage}</span><button disabled={invites.length < 12} onClick={() => setInvitePage(p => p + 1)}>Keyingi</button></div>
        </div>}
      </div>
      <div className="section-heading"><span>{search.trim().length >= 2 ? 'Qidiruv natijalari' : workspaceMode === 'CHANNEL' ? 'Kanallar katalogi' : workspaceMode === 'GROUP' ? 'Guruhlar' : 'Xabarlar'}</span><span className="badge-count">{search.trim().length >= 2 ? searchResults.length + spaceResults.length : workspaceMode === 'CHANNEL' ? channels.length : visibleConversations.length}</span></div>
      {workspaceMode !== 'CHANNEL' && search.trim().length < 2 && <div className="inbox-filters" aria-label="Suhbatlar filtri"><button aria-pressed={!unreadOnly} onClick={() => setUnreadOnly(false)}>Barchasi</button><button aria-pressed={unreadOnly} onClick={() => setUnreadOnly(true)}>O‘qilmagan <span>{visibleConversations.filter(c => c.unreadCount > 0).length}</span></button></div>}
      <div className="conversation-list">
        {workspaceMode === 'CHANNEL' && search.trim().length < 2 ? <>
          {!channels.length && <div className="list-note"><Megaphone size={28}/><strong>Kanallarni kashf qiling</strong>Yangi kanal oching yoki keyinroq bu ro‘yxatni yangilang.</div>}
          {channels.map(channel => <article className="channel-directory-item" key={channel.id}>
            <div className="community-mark channel-mark"><Megaphone size={19}/></div>
            <div className="conversation-info"><strong>{channel.name}</strong><span>{channel.description || `@${channel.creator?.username ?? 'egasi'}`}</span><small>{channel.memberCount} kuzatuvchi · {channel.messageCount} post</small></div>
            {channel.isMember ? <button className="channel-action secondary" onClick={() => selectChat(channel.id)}>Ochish</button> : <button className="channel-action" disabled={communityBusy} onClick={() => void joinChannel(channel)}>Kuzatish</button>}
          </article>)}
        </> : search.trim().length >= 2 ? <>
          {searching && <div className="list-note">Qidirilmoqda...</div>}
          {!searching && !searchResults.length && !spaceResults.length && <div className="list-note">Hech kim topilmadi.</div>}
          {searchResults.map(person => <button className="conversation-item" key={person.id} onClick={() => router.push(`/profile/${encodeURIComponent(person.username)}`)}>
            <Avatar user={person} /><div className="conversation-info"><strong>{nameOf(person)}</strong><span>@{person.username}</span></div><ArrowRight size={18} className="muted" />
          </button>)}
          {spaceResults.map(space => <button className="conversation-item" key={space.id} disabled={communityBusy} onClick={() => setSpacePreview(space)}>
            <div className="community-mark">{space.type === 'GROUP' ? <UsersRound size={19}/> : <Megaphone size={19}/>}</div>
            <div className="conversation-info"><strong>{space.name}</strong><span>@{space.username} · {space.type === 'GROUP' ? 'Guruh' : 'Kanal'}</span></div>
            <ArrowRight size={18} className="muted" />
          </button>)}
        </> : <>
          {!visibleConversations.length && !unreadOnly && <div className="list-note">{workspaceMode === 'GROUP' ? <UsersRound size={28}/> : <MessageCircleMore size={28}/>}<strong>{workspaceMode === 'GROUP' ? 'Birinchi guruhingizni yarating' : 'Davrangizni yarating'}</strong>{workspaceMode === 'GROUP' ? 'Yaqinlaringizni tanlang va birgalikda suhbat qiling.' : 'Do‘stingizni qidiring va birinchi xabarni yuboring.'}</div>}
          {unreadOnly && !visibleConversations.some(c => c.unreadCount > 0) && <div className="list-note">Hamma xabar o‘qilgan.<br/>Yangi xabarlar shu yerda ko‘rinadi.</div>}
          {visibleConversations.map(conv => <button className={`conversation-item ${activeId === conv.id ? 'selected' : ''}`} key={conv.id} onClick={() => selectChat(conv.id)}>
            {conv.type === 'DIRECT' ? <Avatar user={conv.peer} online={conv.peer ? !!online[conv.peer.id] : false} /> : <div className={`community-mark ${conv.type === 'CHANNEL' ? 'channel-mark' : ''}`}>{conv.type === 'GROUP' ? <UsersRound size={19}/> : <Megaphone size={19}/>}</div>}
            <div className="conversation-info"><div className="conversation-top"><strong>{conv.type === 'DIRECT' ? nameOf(conv.peer) : conv.name || (conv.type === 'GROUP' ? 'Guruh' : 'Kanal')}</strong><time>{conv.lastMessage ? shortDate(conv.lastMessage.createdAt) : ''}</time></div>
              <div className="conversation-preview"><span>{conv.lastMessage ? `${conv.type !== 'DIRECT' && conv.lastMessage.senderId !== me.id ? `${conv.lastMessage.sender?.firstName || conv.lastMessage.sender?.username}: ` : conv.lastMessage.senderId === me.id ? 'Siz: ' : ''}${conv.lastMessage.deletedAt ? 'Xabar o‘chirildi' : conv.lastMessage.content}` : conv.type === 'DIRECT' ? `@${conv.peer?.username ?? ''}` : `${conv.memberCount} a’zo`}</span>
                {conv.unreadCount > 0 && <i className="unread-counter">{conv.unreadCount > 99 ? '99+' : conv.unreadCount}</i>}
              </div>
            </div>
          </button>)}
        </>}
      </div>
      <button className="sidebar-user" aria-label="Mening profilim" onClick={() => setProfileOpen(true)}>
        <Avatar user={me} size="small" /><div className="sidebar-user-info"><strong>{nameOf(me)}</strong><span>@{me.username}</span></div><Settings size={18} className="muted" />
      </button>
    </aside>

    <section className="conversation-panel">
      {!activeId ? <div className="empty-chat"><div className="empty-visual" aria-hidden="true"><div className="empty-illustration"><MessageCircleMore size={48} strokeWidth={1.6} /></div></div><span className="eyebrow">UZBEKGRAM</span><h2>Muloqot shu yerdan boshlanadi</h2><p>Yaqinlaringizni ism yoki username orqali toping. Birinchi xabar bilan suhbatni boshlang.</p><button className="button-primary start-conversation" onClick={focusSearch}><Pencil size={18}/> Yangi suhbat boshlash</button></div> : <>
        <header className="chat-header">
          <button className="icon-btn mobile-back" aria-label="Chatlar ro‘yxatiga qaytish" onClick={closeChat}><ArrowLeft /></button>
          {activeConversation?.type === 'DIRECT' ? <Avatar user={peer} size="small" online={peer ? !!online[peer.id] : false} /> : <div className={`community-mark chat-community-mark ${activeConversation?.type === 'CHANNEL' ? 'channel-mark' : ''}`}>{activeConversation?.type === 'CHANNEL' ? <Megaphone size={19}/> : <UsersRound size={19}/>}</div>}
          {activeConversation?.type === 'DIRECT' && peer ? <button className="chat-contact contact-link" aria-label={`${nameOf(peer)} profilini ochish`} onClick={() => router.push(`/profile/${encodeURIComponent(peer.username)}`)}>{contactInfo}</button> : <div className="chat-contact">{contactInfo}</div>}
          <div className="chat-actions">
            <button className="icon-btn" aria-label="Xabarlarni qidirish" title="Xabarlarni qidirish" aria-expanded={messageSearchOpen} onClick={() => {setMessageSearchOpen(v => !v); setMessageQuery(''); setMessageResults([]);}}><Search size={21}/></button>
            <details className="chat-menu">
              <summary className="icon-btn" aria-label="Suhbat amallari"><MoreVertical size={21}/></summary>
              <div className="chat-menu-items">
                {activeConversation?.isOwner && activeConversation.type !== 'DIRECT' && <>
                  <button onClick={e => { e.currentTarget.closest('details')?.removeAttribute('open'); setSpaceSettings({ id: activeConversation.id, isPublic: activeConversation.isPublic === true, username: activeConversation.username ?? '' }); }}><Settings size={17}/> Sozlamalar</button>
                  <button onClick={e => { e.currentTarget.closest('details')?.removeAttribute('open'); setInviteSpaceId(activeConversation.id); setGroupOpen(true); }}><UsersRound size={17}/> Taklif qilish</button>
                </>}
                {activeConversation && activeConversation.type === 'GROUP' && activeConversation.memberCount > 1 && <button disabled={communityBusy} onClick={e => { e.currentTarget.closest('details')?.removeAttribute('open'); void leaveCommunity(activeConversation); }}><LogOut size={17}/> Guruhdan chiqish</button>}
                {activeConversation?.type === 'CHANNEL' && !activeConversation.isOwner && <button disabled={communityBusy} onClick={e => { e.currentTarget.closest('details')?.removeAttribute('open'); void leaveCommunity(activeConversation); }}><LogOut size={17}/> Kuzatishni to‘xtatish</button>}
                <button onClick={e => { e.currentTarget.closest('details')?.removeAttribute('open'); setNotice(`Suhbat: ${activeTitle}. Xabarlar serverda saqlanadi va end-to-end shifrlanmagan. Loyiha egasining tarixni ko‘rishi auditga yoziladi.`); }}><CircleHelp size={17}/> Suhbat ma’lumotlari</button>
              </div>
            </details>
          </div>
        </header>
        {messageSearchOpen && <section className="message-search-panel" aria-label="Suhbatdagi qidiruv">
          <div className="message-search-field"><Search size={18}/><input autoFocus aria-label="Xabar ichidan qidirish" maxLength={100} value={messageQuery} onChange={e => {setMessageResults([]); setMessageSearchBusy(true); setMessageQuery(e.target.value);}} placeholder="Xabar matnini qidiring"/><button className="icon-btn" aria-label="Xabar qidiruvini yopish" onClick={() => {setMessageSearchOpen(false);setMessageQuery('');setMessageResults([]);}}><X size={18}/></button></div>
          <div className="message-search-results">
            {messageSearchBusy ? <p>Qidirilmoqda...</p> : messageSearchError ? <p role="alert">{messageSearchError}</p> : messageQuery.trim().length < 2 ? <p>Kamida 2 ta belgi kiriting.</p> : !messageResults.length ? <p>Xabar topilmadi.</p> : <>
              <p>{messageResults.length}{messageResults.length === 50 ? '+' : ''} ta natija</p>
              {messageResults.map(m => <article className="message-search-result" key={m.id}><strong>{m.sender?.firstName ?? ''}</strong><time>{shortDate(m.createdAt)}</time><span>{m.content}</span></article>)}
            </>}
          </div>
        </section>}
        {!connected && <div className="connection-banner" role="status">Aloqa tiklanmoqda. Yozayotgan xabaringiz shu yerda saqlanadi.</div>}
        <div className="messages-area" ref={messagesArea} onScroll={event => { const area = event.currentTarget; const near = area.scrollHeight - area.scrollTop - area.clientHeight < 100; followBottom.current = near; setAwayFromBottom(!near); }}>
          <div className="messages-content">
            {nextCursor && <button className="load-older" onClick={loadOlder} disabled={loadingOlder}><ChevronDown size={15} className="rotate-icon" /> Oldingi xabarlarni yuklash</button>}
            {loadingMessages && <div className="messages-hint">Xabarlar yuklanmoqda...</div>}
            {!loadingMessages && !messages.length && <div className="first-message"><MessageCircleMore size={33} /><strong>Yangi suhbat</strong><span>Bir salomdan boshlang.</span></div>}
            {messages.map((message, index) => {
              const mine = message.senderId === me.id;
              const date = new Date(message.createdAt).toDateString();
              const showDate = index === 0 || new Date(messages[index - 1].createdAt).toDateString() !== date;
              return <div key={message.id}>
                {showDate && <div className="date-divider"><span>{new Intl.DateTimeFormat('uz-UZ', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(message.createdAt))}</span></div>}
                <div className={`message-row ${mine ? 'outgoing' : 'incoming'}`}><div className={`message-bubble ${mine ? 'bubble-out' : 'bubble-in'}`}>
                  {activeConversation?.type !== 'DIRECT' && !mine && <span className="message-author">{message.sender?.firstName || message.sender?.username || 'A’zo'}</span>}
                  {message.replyTo && !message.deletedAt && <div className="reply-quote">{message.replyTo.deletedAt ? 'Xabar o‘chirildi' : message.replyTo.content}</div>}
                  <span className={message.deletedAt ? "message-text deleted-message" : "message-text"}>{message.deletedAt ? 'Xabar o‘chirildi' : message.content}</span>
                  {message.attachment && !message.deletedAt && <a className="attachment-download" href={`${API_BASE}/api/messages/${message.id}/media`}>Yuklab olish · {Math.ceil(message.attachment.size / 1024)} KB</a>}
                  <div className="bubble-footer">{message.editedAt && !message.deletedAt && <span className="edited-label">tahrirlangan</span>}<time>{dateTime(message.createdAt)}</time>{mine && !message.deletedAt && <MessageStatus message={message} />}</div>
                  {message.localState === 'failed' && <button type="button" className="retry-message" disabled={!connected} onClick={() => transmit(message)}>Qayta yuborish</button>}
                  {!message.deletedAt && !!message.reactions.length && <div className="reaction-chips">{REACTIONS.filter(e => message.reactions.some(r => r.emoji === e)).map(emoji => <button key={emoji} type="button" aria-label={`Reaksiya ${emoji}`} aria-pressed={message.reactions.some(r => r.emoji === emoji && r.userId === me.id)} disabled={!connected || reactionBusy} onClick={() => reactTo(message, emoji)}>{emoji} {message.reactions.filter(r => r.emoji === emoji).length}</button>)}</div>}
                  {!message.deletedAt && !message.localState && reactionPicker === message.id && <div className="reaction-picker" aria-label="Emoji tanlash">{REACTIONS.map(emoji => <button key={emoji} type="button" aria-label={`Tanlash ${emoji}`} disabled={!connected || reactionBusy} onClick={() => reactTo(message, emoji)}>{emoji}</button>)}</div>}
                  {!message.deletedAt && !message.localState && <details className="message-actions" onKeyDown={event => { if (event.key === 'Escape') { event.currentTarget.open = false; event.currentTarget.querySelector('summary')?.focus(); } }}><summary aria-label="Xabar amallari" title="Xabar amallari"><MoreVertical size={16}/></summary><div className="message-tools" onClick={event => { const details = event.currentTarget.closest('details'); if (details) details.open = false; composerInput.current?.focus(); }}>
                    <button type="button" title="Reaksiya qo‘shish" aria-label="Reaksiya qo‘shish" aria-expanded={reactionPicker === message.id} onClick={() => setReactionPicker(current => current === message.id ? null : message.id)}><Smile size={15}/></button>
                    <button type="button" title="Javob berish" aria-label="Javob berish" onClick={() => {setEditing(null); setReplyTo(message);}}><Reply size={15}/></button>
                    {mine && <><button type="button" title="Tahrirlash" aria-label="Tahrirlash" onClick={() => {setReplyTo(null);setEditing(message);setText(message.content);}}><Pencil size={14}/></button><button type="button" title="O‘chirish" aria-label="O‘chirish" onClick={() => changeMessage(message,'delete')} disabled={actionBusy}><Trash2 size={14}/></button></>}
                  </div></details>}
                </div></div>
              </div>;
            })}
            <div ref={listEndRef} />
          </div>
        </div>
        {awayFromBottom && <button className="jump-latest" onClick={() => { followBottom.current = true; setAwayFromBottom(false); listEndRef.current?.scrollIntoView({block:'end'}); }}><ChevronDown size={18}/> Oxirgi xabarlar</button>}
        {(replyTo || editing) && <div className="composer-context"><div><strong>{editing ? 'Xabarni tahrirlash' : 'Javob berish'}</strong><span>{(editing ?? replyTo)?.content}</span></div><button className="icon-btn" aria-label="Bekor qilish" onClick={() => {if (editing) setText('');setEditing(null);setReplyTo(null);}}><X size={18}/></button></div>}
        {activeConversation?.type === 'CHANNEL' && !activeConversation.isOwner ? <div className="channel-readonly">Bu kanalda postlarni faqat kanal egasi joylaydi.</div> : <form className="message-composer" onSubmit={send}>
          <textarea ref={composerInput} aria-label="Xabar matni" value={text} onChange={e => typingChanged(e.target.value)} onKeyDown={keyboard} rows={1} placeholder={activeConversation?.type === 'CHANNEL' ? 'Kanalga post yozing…' : 'Xabar yozing…'} maxLength={4096} />
          <button type="submit" className="send-button" title="Yuborish" aria-label={activeConversation?.type === 'CHANNEL' ? 'Kanalga post yuborish' : 'Xabar yuborish'} disabled={!text.trim() || !connected || actionBusy}><SendHorizontal size={21} /></button>
        </form>}
      </>}
    </section>

    {notice && <div className="toast" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Yopish"><X size={15} /></button></div>}
    <dialog ref={profileDialog} className="profile-modal" aria-label="Profilni tahrirlash" onCancel={() => setProfileOpen(false)} onClose={() => setProfileOpen(false)}>
      <div className="modal-top"><h2>Shaxsiy profil</h2><button className="icon-btn" aria-label="Profilni yopish" onClick={() => setProfileOpen(false)}><X /></button></div>
      <div className="profile-identity"><Avatar user={me} size="large" /><strong>{nameOf(me)}</strong><span>@{me.username}</span></div>
      <form onSubmit={saveProfile} className="profile-fields">
        <label className="username-label">Username<span className="username-input"><span aria-hidden="true">@</span><input required minLength={usernameIsShortLegacy ? undefined : 5} maxLength={24} pattern={usernameIsShortLegacy ? undefined : '[a-zA-Z0-9_]{5,24}'} autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username" aria-describedby="username-help username-status" disabled={profileBusy} value={profile.username} onChange={e => { setProfileError(''); setProfile(current => ({ ...current, username: e.target.value })); }} /></span></label>
        <small id="username-help" className="username-help">Profilingiz username orqali topiladi. 5–24 ta belgi ishlating; harflar kichik ko‘rinishda saqlanadi.</small>
        <p id="username-status" className={`username-status username-${usernameAvailability}`} role={usernameAvailability === 'taken' ? 'alert' : 'status'} aria-live="polite">{usernameStatusText[usernameAvailability]}</p>
        {usernameServerError && <p className="form-error" role="alert">{profileError}</p>}
        <label>Ism<input required maxLength={60} value={profile.firstName} onChange={e => setProfile(current => ({ ...current, firstName: e.target.value }))} /></label>
        <label>Familiya<input maxLength={60} value={profile.lastName} onChange={e => setProfile(current => ({ ...current, lastName: e.target.value }))} /></label>
        <label>O‘zim haqimda<textarea maxLength={240} value={profile.bio} onChange={e => setProfile(current => ({ ...current, bio: e.target.value }))} /></label>
        <label className="activity-setting"><input type="checkbox" checked={profile.showActivity} onChange={e => setProfile(current => ({ ...current, showActivity: e.target.checked }))}/> Onlayn holatim va oxirgi faolligimni boshqalarga ko‘rsatish</label>
        {profileError && !usernameServerError && <p className="form-error" role="alert">{profileError}</p>}
        <button className="button-primary" disabled={profileBusy || usernameAvailability === 'checking' || usernameAvailability === 'taken' || usernameAvailability === 'invalid'} type="submit">{profileBusy ? 'Saqlanmoqda...' : usernameAvailability === 'checking' ? 'Username tekshirilmoqda…' : 'O‘zgarishlarni saqlash'}</button></form>
      <div className="profile-notice"><CircleHelp size={15} /> Email: {me.email}</div>
      <button className="logout-row" onClick={logout}><LogOut size={17} /> Akkauntdan chiqish</button>
    </dialog>
    <dialog ref={groupDialog} className="profile-modal community-dialog" aria-label={inviteSpaceId ? 'Taklif yuborish' : 'Guruh yaratish'} onCancel={() => { setGroupOpen(false); setInviteSpaceId(null); }} onClose={() => { setGroupOpen(false); setInviteSpaceId(null); }}>
      <div className="modal-top"><h2>{inviteSpaceId ? 'Foydalanuvchilarni taklif qilish' : 'Yangi guruh'}</h2><button className="icon-btn" aria-label="Yopish" onClick={() => { setGroupOpen(false); setInviteSpaceId(null); }}><X/></button></div>
      <form className="profile-fields" onSubmit={createGroup}>
        {!inviteSpaceId && <>
        <label>Guruh nomi<input required minLength={2} maxLength={80} value={groupName} onChange={event => setGroupName(event.target.value)} placeholder="Masalan, Do‘stlar"/></label>
        <label>Tavsif<textarea maxLength={300} value={groupDescription} onChange={event => setGroupDescription(event.target.value)} placeholder="Guruh haqida qisqacha"/></label>
        <label className="activity-setting"><input type="checkbox" checked={groupPublic} onChange={e => setGroupPublic(e.target.checked)}/> Ommaviy guruh</label>
        {groupPublic && <label>Username<input value={groupUsername} maxLength={24} pattern="[a-zA-Z0-9_]{5,24}" onChange={e => setGroupUsername(e.target.value.replace(/^@/, '').toLowerCase())} placeholder="Bo‘sh qolsa avtomatik yaratiladi"/></label>}
        </>}
        <label>A’zolarni qidirish<input value={groupSearch} onChange={event => setGroupSearch(event.target.value)} placeholder="Ism yoki username"/></label>
        <div className="community-selection" aria-label="Taklif qilinadigan foydalanuvchilar">{groupMembers.map(user => <button type="button" key={user.id} onClick={() => setGroupMembers(current => current.filter(item => item.id !== user.id))}>{nameOf(user)} <X size={14}/></button>)}{!groupMembers.length && <span>Kamida bitta odamni taklif qiling. Ular o‘zlari rozilik beradi.</span>}</div>
        {groupSearchResults.map(user => { const selected = groupMembers.some(item => item.id === user.id); return <button type="button" className={`community-user-result ${selected ? 'selected' : ''}`} key={user.id} onClick={() => setGroupMembers(current => selected ? current.filter(item => item.id !== user.id) : [...current, user])}><Avatar user={user} size="small"/><span>{nameOf(user)} <small>@{user.username}</small></span><span>{selected ? 'Tanlandi' : 'Taklif qilish'}</span></button>; })}
        <button className="button-primary" type="submit" disabled={communityBusy || (inviteSpaceId ? !groupMembers.length : !groupName.trim())}>{communityBusy ? 'Saqlanmoqda…' : inviteSpaceId ? 'Taklif yuborish' : 'Guruh yaratish'}</button>
      </form>
    </dialog>
    <dialog ref={channelDialog} className="profile-modal community-dialog" aria-label="Kanal yaratish" onCancel={() => setChannelOpen(false)} onClose={() => setChannelOpen(false)}>
      <div className="modal-top"><h2>Yangi kanal</h2><button className="icon-btn" aria-label="Kanal yaratishni yopish" onClick={() => setChannelOpen(false)}><X/></button></div>
      <form className="profile-fields" onSubmit={createChannel}>
        <label>Kanal nomi<input required minLength={2} maxLength={80} value={channelName} onChange={event => setChannelName(event.target.value)} placeholder="Masalan, Mahalla yangiliklari"/></label>
        <label>Tavsif<textarea maxLength={300} value={channelDescription} onChange={event => setChannelDescription(event.target.value)} placeholder="Kanal mavzusi"/></label>
        <label className="activity-setting"><input type="checkbox" checked={channelPublic} onChange={e => setChannelPublic(e.target.checked)}/> Ommaviy kanal</label>
        {channelPublic && <label>Username<input value={channelUsername} maxLength={24} pattern="[a-zA-Z0-9_]{5,24}" onChange={e => setChannelUsername(e.target.value.replace(/^@/, '').toLowerCase())} placeholder="Bo‘sh qolsa avtomatik yaratiladi"/></label>}
        <p className="profile-notice"><Megaphone size={16}/> Postlarni faqat kanal egasi yuboradi.</p>
        <button className="button-primary" type="submit" disabled={communityBusy || !channelName.trim()}>{communityBusy ? 'Yaratilmoqda…' : 'Kanal yaratish'}</button>
      </form>
    </dialog>
    <dialog ref={spaceDialog} className="profile-modal community-dialog" aria-label="Guruh yoki kanal sozlamalari" onCancel={() => setSpaceSettings(null)} onClose={() => setSpaceSettings(null)}>
      <div className="modal-top"><h2>Ko‘rinish sozlamalari</h2><button className="icon-btn" aria-label="Sozlamalarni yopish" onClick={() => setSpaceSettings(null)}><X/></button></div>
      {spaceSettings && <form className="profile-fields" onSubmit={saveSpaceSettings}>
        <label className="activity-setting"><input type="checkbox" checked={spaceSettings.isPublic} onChange={e => setSpaceSettings({ ...spaceSettings, isPublic: e.target.checked })}/> Ommaviy ko‘rinish</label>
        {spaceSettings.isPublic && <label>Username<input required minLength={5} maxLength={24} pattern="[a-zA-Z0-9_]{5,24}" value={spaceSettings.username} onChange={e => setSpaceSettings({ ...spaceSettings, username: e.target.value.replace(/^@/, '').toLowerCase() })}/></label>}
        <p className="profile-notice">{spaceSettings.isPublic ? 'Username orqali topish va ixtiyoriy qo‘shilish mumkin.' : 'Faqat a’zolar ko‘radi. Qo‘shilish uchun taklif kerak.'}</p>
        <button className="button-primary" type="submit" disabled={communityBusy}>Saqlash</button>
      </form>}
    </dialog>
    <dialog ref={spacePreviewDialog} className="profile-modal space-preview" aria-label="Guruh yoki kanal haqida" onCancel={() => setSpacePreview(null)} onClose={() => setSpacePreview(null)}>
      <div className="modal-top"><h2>{spacePreview?.type === 'CHANNEL' ? 'Kanal haqida' : 'Guruh haqida'}</h2><button className="icon-btn" aria-label="Yopish" onClick={() => setSpacePreview(null)}><X/></button></div>
      {spacePreview && <>
        <div className="space-preview-identity"><div className="community-mark">{spacePreview.type === 'CHANNEL' ? <Megaphone size={23}/> : <UsersRound size={23}/>}</div><div><strong>{spacePreview.name}</strong><span>@{spacePreview.username}</span></div></div>
        <p>{spacePreview.description || 'Tavsif qo‘shilmagan.'}</p>
        <button className="button-primary" disabled={communityBusy} onClick={() => { const space = spacePreview; setSpacePreview(null); void joinPublicSpace(space); }}>Qo‘shilish</button>
      </>}
    </dialog>
  </main>;
}
