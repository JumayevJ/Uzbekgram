import { api } from './api';

export async function openGoogle(intent: 'login' | 'register' | 'link', inviteCode?: string) {
  const { url } = await api<{ url: string }>('/api/auth/google/start', {
    method: 'POST', body: JSON.stringify({ channel: 'web', intent, inviteCode }),
  });
  if (new URL(url).origin !== 'https://accounts.google.com') throw new Error('Google manzilini tasdiqlab bo‘lmadi.');
  window.location.assign(url);
}

export function googleMessage(status?: string): string {
  switch (status) {
    case 'linked': return 'Google hisobi ulandi. Endi Google orqali ham kirishingiz mumkin.';
    case 'existing': return 'Mavjud hisobingizga parol bilan kiring va profil sozlamalarida Google hisobini ulang.';
    case 'register': return 'Bu Google hisobi bilan avval ro‘yxatdan o‘ting.';
    case 'expired': return 'Google so‘rovi muddati tugadi. Qayta urinib ko‘ring.';
    case 'cancelled': return 'Google orqali kirish bekor qilindi.';
    case 'invalid': return 'Google email manzilini tasdiqlab bo‘lmadi.';
    case 'failed': return 'Google orqali kirish amalga oshmadi. Qayta urinib ko‘ring.';
    default: return '';
  }
}
