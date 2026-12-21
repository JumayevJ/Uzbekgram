import { Injectable, ServiceUnavailableException } from '@nestjs/common';

export const emailPattern = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;

export function emailDeliveryConfig() {
  const key = process.env.BREVO_API_KEY?.trim();
  const sender = process.env.BREVO_FROM_EMAIL?.trim();
  if (!key || !sender || !emailPattern.test(sender)) {
    throw new ServiceUnavailableException('Email kodi yuborish hali sozlanmagan.');
  }
  return { key, sender };
}

@Injectable()
export class BrevoMailer {
  async sendCode(email: string, code: string) {
    const { key, sender } = emailDeliveryConfig();
    try {
      const sent = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8_000),
        headers: { 'api-key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          sender: { name: 'Uzbekgram', email: sender },
          to: [{ email }],
          subject: 'Uzbekgram kirish kodi',
          textContent: `Uzbekgram uchun tasdiqlash kodingiz: ${code}\n\nKod 5 daqiqa amal qiladi. Uni hech kimga bermang. Agar kodni siz so‘ramagan bo‘lsangiz, bu xatni e’tiborsiz qoldiring.`,
        }),
      });
      if (!sent.ok) throw new Error('Delivery failed');
    } catch {
      throw new ServiceUnavailableException('Email yuborilmadi. Birozdan keyin qayta urinib ko‘ring.');
    }
  }
}
