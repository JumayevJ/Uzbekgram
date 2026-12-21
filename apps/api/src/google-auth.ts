import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Post, Query, Req, Res, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library';
import { AuthService, cookieFromHeader, rejectLegacySignIn, requireBetaInvite, setSessionCookie } from './auth';
import { PrismaService } from './prisma';

const cookieName = 'uzbekgram_google_state';
const attemptTtl = 10 * 60_000;
const callbackPath = '/api/auth/google/callback';
const mobileReturn = 'uzbekgram://google-auth';
const random = () => randomBytes(32).toString('hex');
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const isToken = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const cookieOptions = () => ({ httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, path: callbackPath });

function config() {
  rejectLegacySignIn();
  const id = process.env.GOOGLE_CLIENT_ID;
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  const webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:3000';
  const apiOrigin = process.env.GOOGLE_CALLBACK_ORIGIN ?? webOrigin;
  if (!id || !secret) throw new ServiceUnavailableException('Google orqali kirish hali sozlanmagan.');
  const client = new OAuth2Client(id, secret, new URL(callbackPath, apiOrigin).href);
  return { id, webOrigin, apiOrigin, client };
}

@Controller('api/auth/google')
export class GoogleAuthController {
  constructor(private readonly prisma: PrismaService, private readonly auth: AuthService) {}

  @Post('start')
  async start(@Body() input: Record<string, unknown>, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { client, webOrigin, apiOrigin } = config();
    const intent = input?.intent;
    const channel = input?.channel;
    const challenge = input?.challenge;
    if ((intent !== 'login' && intent !== 'register' && intent !== 'link') || (channel !== 'web' && channel !== 'mobile')) {
      throw new BadRequestException('Google so‘rovi noto‘g‘ri.');
    }
    if (channel === 'web' && req.headers.origin !== webOrigin) throw new ForbiddenException('Google so‘rov manbasi noto‘g‘ri.');
    if (channel === 'mobile' && (!isToken(challenge) || intent === 'link')) throw new BadRequestException('Google ilova so‘rovi noto‘g‘ri.');
    if (intent === 'register') requireBetaInvite(input.inviteCode);
    const linkUser = intent === 'link' ? await this.auth.resolve(req.headers.cookie) : null;
    if (intent === 'link' && !linkUser) throw new UnauthorizedException('Avval parol orqali hisobingizga kiring.');

    const state = random();
    const nonce = random();
    const { codeVerifier } = await client.generateCodeVerifierAsync();
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.googleAuthAttempt.deleteMany({ where: { expiresAt: { lte: now } } }),
      this.prisma.googleMobileTicket.deleteMany({ where: { expiresAt: { lte: now } } }),
      this.prisma.googleAuthAttempt.create({ data: {
        stateHash: hash(state), verifier: codeVerifier, nonce, intent, channel,
        mobileChallenge: channel === 'mobile' && isToken(challenge) ? challenge : null,
        linkUserId: linkUser?.id, expiresAt: new Date(now.getTime() + attemptTtl),
      } }),
    ]);
    if (channel === 'mobile') {
      const open = new URL('/api/auth/google/open', apiOrigin);
      open.searchParams.set('state', state);
      return { url: open.href };
    }
    res.cookie(cookieName, state, { ...cookieOptions(), maxAge: attemptTtl });
    return { url: this.googleUrl(client, state, nonce, codeVerifier) };
  }

  @Get('open')
  async open(@Query('state') state: unknown, @Res() res: Response) {
    const { client } = config();
    if (!isToken(state)) throw new BadRequestException('Google so‘rovi noto‘g‘ri.');
    const attempt = await this.prisma.googleAuthAttempt.findUnique({ where: { stateHash: hash(state) } });
    if (!attempt || attempt.channel !== 'mobile' || attempt.expiresAt <= new Date()) throw new BadRequestException('Google so‘rovi tugagan.');
    res.cookie(cookieName, state, { ...cookieOptions(), maxAge: attempt.expiresAt.getTime() - Date.now() });
    res.redirect(303, this.googleUrl(client, state, attempt.nonce, attempt.verifier));
  }

  @Get('callback')
  async callback(@Query('state') state: unknown, @Query('code') code: unknown, @Req() req: Request, @Res() res: Response) {
    const { client, id, webOrigin } = config();
    const cookie = cookieFromHeader(req.headers.cookie, cookieName);
    // A callback from another browser cannot consume the attempt or start an app session.
    if (!isToken(state) || state !== cookie) {
      res.redirect(303, new URL('/login?google=expired', webOrigin).href);
      return;
    }
    res.clearCookie(cookieName, cookieOptions());
    const attempt = await this.prisma.googleAuthAttempt.delete({ where: { stateHash: hash(state) } }).catch((error: any) => {
      if (error.code === 'P2025') return null;
      throw error;
    });
    if (!attempt) { res.redirect(303, new URL('/login?google=expired', webOrigin).href); return; }
    const returnTo = (key: string, value: string) => {
      const destination = new URL(attempt.channel === 'mobile' ? mobileReturn : attempt.intent === 'register' ? '/register' : attempt.intent === 'link' ? '/chat' : '/login', webOrigin);
      destination.searchParams.set(key, value);
      res.redirect(303, destination.href);
    };
    if (attempt.expiresAt <= new Date()) { returnTo('google', 'expired'); return; }
    if (typeof code !== 'string' || code.length < 1 || code.length > 4096) { returnTo('google', 'cancelled'); return; }
    try {
      const { tokens } = await client.getToken({ code, codeVerifier: attempt.verifier });
      if (!tokens.id_token) throw new Error('Missing Google identity');
      const verified = await client.verifyIdToken({ idToken: tokens.id_token, audience: id });
      const payload = verified.getPayload();
      const email = payload?.email?.trim().toLowerCase();
      if (!payload?.sub || payload.nonce !== attempt.nonce || !payload.email_verified || !email || email.length > 254) {
        returnTo('google', 'invalid');
        return;
      }
      const identity = { subject: payload.sub, email, firstName: payload.given_name?.trim().slice(0, 60) || 'Google', lastName: payload.family_name?.trim().slice(0, 60) || '' };
      if (attempt.intent === 'link') {
        const user = await this.auth.resolve(req.headers.cookie);
        if (!user || user.id !== attempt.linkUserId) { returnTo('google', 'expired'); return; }
        await this.auth.linkGoogle(user, identity);
        returnTo('google', 'linked');
        return;
      }
      const userId = await this.auth.googleUser(identity, attempt.intent === 'register');
      if (attempt.channel === 'mobile' && attempt.mobileChallenge) {
        const ticket = random();
        await this.prisma.googleMobileTicket.create({ data: {
          ticketHash: hash(ticket), userId, mobileChallenge: attempt.mobileChallenge, expiresAt: new Date(Date.now() + 60_000),
        } });
        returnTo('ticket', ticket);
        return;
      }
      setSessionCookie(res, (await this.auth.issueSession(userId)).token);
      res.redirect(303, new URL('/chat', webOrigin).href);
    } catch (error) {
      // Never log authorization codes, provider credentials or tokens.
      returnTo('google', error instanceof ConflictException ? 'existing' : error instanceof UnauthorizedException ? 'register' : 'failed');
    }
  }

  @Post('mobile/exchange')
  async exchange(@Body() input: Record<string, unknown>) {
    rejectLegacySignIn();
    const ticket = input?.ticket;
    const verifier = input?.verifier;
    if (!isToken(ticket) || !isToken(verifier)) throw new BadRequestException('Google ilova so‘rovi noto‘g‘ri.');
    const ticketHash = hash(ticket);
    const stored = await this.prisma.googleMobileTicket.findUnique({ where: { ticketHash } });
    if (!stored) throw new UnauthorizedException('Google so‘rovi tugagan.');
    const consumed = await this.prisma.googleMobileTicket.deleteMany({ where: {
      ticketHash, mobileChallenge: hash(verifier), expiresAt: { gt: new Date() },
    } });
    if (!consumed.count) throw new UnauthorizedException('Google so‘rovi tugagan yoki tasdiqlanmadi.');
    return this.auth.issueSession(stored.userId);
  }

  private googleUrl(client: OAuth2Client, state: string, nonce: string, verifier: string) {
    const url = new URL(client.generateAuthUrl({
      scope: ['openid', 'email', 'profile'], state, prompt: 'select_account',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: CodeChallengeMethod.S256,
    }));
    url.searchParams.set('nonce', nonce);
    return url.href;
  }
}
