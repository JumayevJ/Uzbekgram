import type { User } from '../lib/api';
export default function Avatar({ user, size = 'medium', online = false }: { user: Partial<User> | null; size?: 'small' | 'medium' | 'large'; online?: boolean }) {
  const initials = `${(user?.firstName ?? '?').charAt(0)}${(user?.lastName ?? '').charAt(0)}`.toUpperCase();
  return <span className={`avatar avatar-${size}`} title={user?.username ? `@${user.username}` : 'User'}>
    {user?.avatarUrl ? <img src={user.avatarUrl} alt="Profile" /> : initials}
    {online && <i className="presence-dot" aria-label="Online" />}
  </span>;
}
