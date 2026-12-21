import { BadRequestException, Body, Controller, ForbiddenException, HttpException, Injectable, Post, Req, Res, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import { AuthService, setSessionCookie } from './auth';
import { BrevoMailer, emailDeliveryConfig, emailPattern } from './brevo';
import { PrismaService } from './prisma';

type Channel = 'web' | 'mobile';
const lifetime = 5 * 60_000;
const cooldown = 60_000;
const attemptsLimit = 5;
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const invalid = () => new UnauthorizedException('Kod noto‘g‘ri yoki muddati tugagan.');

function otpSecret() {
  const secret = process.env.EMAIL_OTP_SECRET;
  if (process.env.EMAIL_OTP_ONLY !== '1' || !secret || secret.length < 32) throw new ServiceUnavailableException('Email orqali kirish hali sozlanmagan.');
  return secret;
}

function codeDigest(secret: string, id: string, code: string) {
  return createHmac('sha256', secret).update(`${id}:${code}`).digest('hex');
}

@Injectable()
export class EmailAuthService {
  constructor(private readonly prisma: PrismaService, private readonly mailer: BrevoMailer, private readonly auth: AuthService) {}

  async start(email: string, channel: Channel) {
    const secret = otpSecret();
    emailDeliveryConfig();
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const attemptId = randomBytes(32).toString('hex');
    const id = digest(attemptId);
    const emailKey = digest(email);
    const now = Date.now();
    const expiresAt = new Date(now + lifetime);
    const dailySetting = Number(process.env.EMAIL_OTP_DAILY_LIMIT ?? 100);
    const dailyLimit = Number.isInteger(dailySetting) && dailySetting > 0 ? Math.min(300, dailySetting) : 100;
    await this.prisma.$transaction(async tx => {
      await tx.emailOtpAttempt.deleteMany({ where: { expiresAt: { lte: new Date(now) } } });
      await tx.emailOtpLimit.deleteMany({ where: { expiresAt: { lte: new Date(now) } } });
      await this.reserve(tx, `cooldown:${emailKey}`, 1, new Date(now + cooldown));
      await this.reserve(tx, `hour:${emailKey}`, 5, new Date((Math.floor(now / 3_600_000) + 1) * 3_600_000));
      await this.reserve(tx, 'global:day', dailyLimit, new Date((Math.floor(now / 86_400_000) + 1) * 86_400_000));
    });
    await this.mailer.sendCode(email, code);
    await this.prisma.$transaction([
      this.prisma.emailOtpAttempt.deleteMany({ where: { email } }),
      this.prisma.emailOtpAttempt.create({ data: { id, email, channel, codeDigest: codeDigest(secret, id, code), expiresAt } }),
    ]);
    return { attemptId, expiresAt: expiresAt.toISOString(), resendAfter: cooldown / 1000 };
  }

  async verify(attemptId: string, code: string, channel: Channel) {
    const secret = otpSecret();
    const id = digest(attemptId);
    const attempt = await this.prisma.emailOtpAttempt.findUnique({ where: { id } });
    const now = new Date();
    if (!attempt || attempt.channel !== channel || attempt.expiresAt <= now || attempt.attempts >= attemptsLimit) throw invalid();
    const where = { id, channel, expiresAt: { gt: now }, attempts: { lt: attemptsLimit } };
    const expected = Buffer.from(attempt.codeDigest, 'hex');
    const submitted = Buffer.from(codeDigest(secret, id, code), 'hex');
    if (!timingSafeEqual(expected, submitted)) {
      await this.prisma.emailOtpAttempt.updateMany({ where, data: { attempts: { increment: 1 } } });
      throw invalid();
    }

    const { userId, revoked } = await this.prisma.$transaction(async tx => {
      if (!(await tx.emailOtpAttempt.deleteMany({ where })).count) throw invalid();
      const account = await tx.user.upsert({
        where: { email: attempt.email }, update: {},
        create: { email: attempt.email, emailVerifiedAt: now, username: `ug_${randomBytes(7).toString('hex')}`, firstName: 'Yangi foydalanuvchi' },
        select: { id: true, emailVerifiedAt: true },
      });
      if (account.emailVerifiedAt) return { userId: account.id, revoked: [] };
      // A legacy account's email was self-asserted. Its first verified inbox login
      // keeps the profile and chats, but ends sessions issued before email verification.
      await tx.user.update({ where: { id: account.id }, data: { emailVerifiedAt: now } });
      const revoked = await tx.session.findMany({ where: { userId: account.id, revokedAt: null }, select: { tokenHash: true } });
      await tx.session.updateMany({ where: { userId: account.id, revokedAt: null }, data: { revokedAt: now } });
      return { userId: account.id, revoked };
    });
    for (const session of revoked) this.auth.sessionEvents.emit('revoked', session.tokenHash);
    return this.auth.issueSession(userId);
  }

  private async reserve(tx: Prisma.TransactionClient, key: string, limit: number, expiresAt: Date) {
    const rows = await tx.$queryRaw<{ count: number }[]>`
      INSERT INTO "EmailOtpLimit" ("key", "count", "expiresAt") VALUES (${key}, 1, ${expiresAt})
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN "EmailOtpLimit"."expiresAt" <= NOW() THEN 1 ELSE "EmailOtpLimit"."count" + 1 END,
        "expiresAt" = CASE WHEN "EmailOtpLimit"."expiresAt" <= NOW() THEN EXCLUDED."expiresAt" ELSE "EmailOtpLimit"."expiresAt" END
      WHERE "EmailOtpLimit"."expiresAt" <= NOW() OR "EmailOtpLimit"."count" < ${limit}
      RETURNING "count"`;
    if (!rows.length) throw new HttpException('Kod yuborish limiti tugadi. Keyinroq qayta urinib ko‘ring.', 429);
  }
}

@Controller('api/auth/email')
export class EmailAuthController {
  constructor(private readonly emails: EmailAuthService) {}

  @Post('start')
  startWeb(@Body() input: Record<string, unknown>, @Req() req: Request) {
    this.webOrigin(req);
    return this.start(input, 'web');
  }

  @Post('verify')
  async verifyWeb(@Body() input: Record<string, unknown>, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.webOrigin(req);
    const result = await this.verify(input, 'web');
    setSessionCookie(res, result.token);
    return { user: result.user };
  }

  @Post('mobile/start')
  startMobile(@Body() input: Record<string, unknown>) { return this.start(input, 'mobile'); }

  @Post('mobile/verify')
  verifyMobile(@Body() input: Record<string, unknown>) { return this.verify(input, 'mobile'); }

  private webOrigin(req: Request) {
    if (req.headers.origin !== (process.env.WEB_ORIGIN ?? 'http://localhost:3000')) throw new ForbiddenException('So‘rov manbasini tasdiqlab bo‘lmadi.');
  }

  private start(input: Record<string, unknown>, channel: Channel) {
    const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : '';
    if (email.length > 254 || !emailPattern.test(email)) throw new BadRequestException('To‘g‘ri email manzilini kiriting.');
    return this.emails.start(email, channel);
  }

  private verify(input: Record<string, unknown>, channel: Channel) {
    const attemptId = input?.attemptId, code = input?.code;
    if (typeof attemptId !== 'string' || !/^[a-f0-9]{64}$/.test(attemptId) || typeof code !== 'string' || !/^\d{6}$/.test(code)) {
      throw new BadRequestException('Emaildagi 6 xonali kodni kiriting.');
    }
    return this.emails.verify(attemptId, code, channel);
  }
}
