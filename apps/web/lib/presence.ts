export function formatLastSeen(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const time = new Intl.DateTimeFormat('uz-UZ', { hour: '2-digit', minute: '2-digit' }).format(date);
  if (date.toDateString() === today.toDateString()) return `Oxirgi faollik: bugun ${time}`;
  if (date.toDateString() === yesterday.toDateString()) return `Oxirgi faollik: kecha ${time}`;
  const day = new Intl.DateTimeFormat('uz-UZ', { day: 'numeric', month: 'short', ...(date.getFullYear() !== today.getFullYear() ? { year: 'numeric' as const } : {}) }).format(date);
  return `Oxirgi faollik: ${day}, ${time}`;
}
