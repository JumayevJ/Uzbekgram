export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export type User = {
  id: string; username: string; firstName: string; lastName: string;
  bio: string; avatarUrl: string | null; email?: string; lastSeen?: string | null; showActivity?: boolean;
};
export type Receipt = { userId: string; deliveredAt: string | null; readAt: string | null };
export type Message = {
  id: string; clientId: string; conversationId: string; senderId: string;
  content: string; createdAt: string; editedAt: string | null; deletedAt: string | null;
  attachment?: { mime: string; size: number } | null;
  reactions: { userId: string; emoji: string }[];
  receipts: Receipt[]; sender?: Pick<User, 'id' | 'username' | 'firstName' | 'avatarUrl'>;
  replyToId?: string | null;
  replyTo?: { id: string; senderId: string; content: string; deletedAt: string | null } | null;
  localState?: 'sending' | 'failed';
};
export type Conversation = {
  id: string; updatedAt: string; peer: User | null;
  type: 'DIRECT' | 'GROUP' | 'CHANNEL'; name: string | null; description: string; createdById: string | null;
  username?: string | null; isPublic?: boolean;
  memberCount: number; isOwner: boolean; members: (User & { role: 'OWNER' | 'MEMBER' })[];
  lastMessage: Message | null; unreadCount: number;
};
export type Channel = { id: string; name: string; description: string; createdById: string | null; memberCount: number; messageCount: number; isMember: boolean; creator: User | null };
export type PublicSpace = { id: string; type: 'GROUP' | 'CHANNEL'; name: string | null; username: string; description: string };

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    cache: 'no-store',
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  const content = await response.json().catch(() => null);
  if (!response.ok) {
    const error = content?.message;
    throw new Error(Array.isArray(error) ? error.join(', ') : typeof error === 'string' ? error : `Request failed (${response.status})`);
  }
  return content as T;
}
