import {
  BadRequestException, Body, CanActivate, Controller, ExecutionContext,
  ConflictException, Get, Injectable, Post, Req, Res, UnauthorizedException, ForbiddenException, UseGuards,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { EventEmitter } from 'node:events';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import * as argon2 from 'argon2';
import { PrismaService } from './prisma';

type PublicUser = { id: string; firstName: string; lastName: string; username: string; email: string; bio: string; avatarUrl: string | null; showActivity: boolean };
export type AuthorizedRequest = Request & { authUser: PublicUser; authSessionId: string };
const PUBLIC_USER = { id: true, firstName: true, lastName: true, username: true, email: true, bio: true, avatarUrl: true, showActivity: true } as const;
const SID = 'uzbekgram_sid';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const secure = () => process.env.NODE_ENV === 'production';
const cookieSettings = () => ({ httpOnly: true as const, secure: secure(), sameSite: 'lax' as const, path: '/' });
const hashToken = (value: string) => createHash('sha256').update(value).digest('hex');
export function setSessionCookie(response: Response, token: string) {
  response.cookie(SID, token, { ...cookieSettings(), maxAge: MAX_AGE_MS });
}

export function requireBetaInvite(code: unknown) {
  const invite = process.env.BETA_INVITE_CODE;
  if (!invite) return;
  const supplied = typeof code === 'string' && code.length <= 256 ? code : '';
  if (!timingSafeEqual(Buffer.from(hashToken(invite)), Buffer.from(hashToken(supplied)))) {
    throw new ForbiddenException('Beta invitation code required');
  }
}

export function rejectLegacySignIn() {
  if (process.env.EMAIL_OTP_ONLY === '1') throw new ForbiddenException('Email orqali kelgan kod bilan kiring.');
}

export type GoogleIdentity = { subject: string; email: string; firstName: string; lastName: string };
export function cookieFromHeader(header: string | undefined, name = SID): string | undefined {
  return header?.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1);
}

@Injectable()
export class AuthService {
  readonly sessionEvents = new EventEmitter();
  constructor(private readonly prisma: PrismaService) {}

  async register(input: any): Promise<PublicUser> {
    rejectLegacySignIn();
    if (!input || typeof input !== 'object') throw new BadRequestException('Invalid request');
    requireBetaInvite(input.inviteCode);
    const email = String(input.email ?? '').trim().toLowerCase();
    const username = String(input.username ?? '').trim().toLowerCase();
    const firstName = String(input.firstName ?? '').trim();
    const lastName = String(input.lastName ?? '').trim();
    const password = input.password;
    if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) throw new BadRequestException('Invalid email');
    if (!/^[a-z0-9_]{5,24}$/.test(username)) throw new BadRequestException('Username 5–24 ta kichik lotin harfi, raqam yoki pastki chiziqdan iborat bo‘lsin');
    if (!firstName || firstName.length > 60 || lastName.length > 60) throw new BadRequestException('Invalid name');
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) throw new BadRequestException('Password must contain 8–128 characters');
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    try {
      return await this.prisma.user.create({ data: { email, username, firstName, lastName, passwordHash }, select: PUBLIC_USER });
    } catch (error: any) {
      if (error.code === 'P2002') throw new BadRequestException('Email or username already registered');
      throw error;
    }
  }

  async login(input: any): Promise<{ user: PublicUser; token: string }> {
    rejectLegacySignIn();
    const identity = String(input?.identity ?? '').trim().toLowerCase();
    const password = input?.password;
    if (!identity || identity.length > 254 || typeof password !== 'string' || password.length > 128) throw new UnauthorizedException('Invalid credentials');
    const account = await this.prisma.user.findFirst({ where: { deletedAt: null, OR: [{ email: identity }, { username: identity }] } });
    // Keep the failure message identical regardless of account existence.
    if (!account?.passwordHash || !(await argon2.verify(account.passwordHash, password))) throw new UnauthorizedException('Invalid credentials');
    return this.issueSession(account.id);
  }

  async issueSession(userId: string): Promise<{ user: PublicUser; token: string }> {
    const active = await this.prisma.user.findFirst({ where: { id: userId, deletedAt: null }, select: { id: true } });
    if (!active) throw new UnauthorizedException('Bu akkaunt faol emas.');
    const token = randomBytes(32).toString('hex');
    const now = new Date();
    const [{ user }] = await this.prisma.$transaction([
      this.prisma.session.create({
        data: { userId, tokenHash: hashToken(token), expiresAt: new Date(now.getTime() + MAX_AGE_MS) },
        select: { user: { select: PUBLIC_USER } },
      }),
      this.prisma.user.updateMany({
        where: { id: userId, deletedAt: null, OR: [{ lastSeen: null }, { lastSeen: { lt: now } }] },
        data: { lastSeen: now },
      }),
    ]);
    return { token, user };
  }

  async googleUser(identity: GoogleIdentity, register: boolean): Promise<string> {
    const { subject, email, firstName, lastName } = identity;
    const linked = await this.prisma.user.findUnique({ where: { googleSubject: subject }, select: { id: true } });
    if (linked) return linked.id;
    if (await this.prisma.user.findUnique({ where: { email }, select: { id: true } })) {
      throw new ConflictException('Link Google from the existing account first');
    }
    if (!register) throw new UnauthorizedException('Register the Google account first');
    const prefix = email.split('@')[0].replace(/[^a-z0-9_]/g, '').slice(0, 15) || 'user';
    const passwordHash = await argon2.hash(randomBytes(32).toString('hex'), { type: argon2.argon2id });
    try {
      const user = await this.prisma.user.create({
        data: { email, firstName, lastName, googleSubject: subject, username: `${prefix}_${randomBytes(4).toString('hex')}`, passwordHash },
        select: { id: true },
      });
      return user.id;
    } catch (error: any) {
      if (error.code === 'P2002') throw new ConflictException('Google or email account already exists');
      throw error;
    }
  }

  async linkGoogle(user: PublicUser, identity: GoogleIdentity): Promise<void> {
    if (user.email !== identity.email) throw new ConflictException('Google email must match the existing account');
    try {
      const updated = await this.prisma.user.updateMany({
        where: { id: user.id, OR: [{ googleSubject: null }, { googleSubject: identity.subject }] },
        data: { googleSubject: identity.subject },
      });
      if (!updated.count) throw new ConflictException('Another Google account is already linked');
    } catch (error: any) {
      if (error.code === 'P2002') throw new ConflictException('Google account already linked');
      throw error;
    }
  }

  async resolveSession(cookieHeader?: string, bearer?: string) {
    const sid = bearer ?? cookieFromHeader(cookieHeader);
    if (!sid || !/^[0-9a-f]{64}$/.test(sid)) return null;
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashToken(sid) },
      include: { user: { select: { ...PUBLIC_USER, deletedAt: true } } },
    });
    if (!session || session.user.deletedAt || session.revokedAt || session.expiresAt.getTime() <= Date.now()) return null;
    const { deletedAt: _deletedAt, ...user } = session.user;
    return { ...session, user };
  }

  async resolve(cookieHeader?: string, bearer?: string): Promise<PublicUser | null> {
    return (await this.resolveSession(cookieHeader, bearer))?.user ?? null;
  }

  async logout(cookieHeader?: string, bearer?: string): Promise<void> {
    const sid = bearer ?? cookieFromHeader(cookieHeader);
    if (sid) {
      const tokenHash = hashToken(sid);
      await this.prisma.session.updateMany({ where: { tokenHash, revokedAt: null }, data: { revokedAt: new Date() } });
      this.sessionEvents.emit('revoked', tokenHash);
    }
  }
}

export function bearerFromHeader(header?: string) {
  if (header === undefined) return undefined;
  // Invalid explicit credentials must not silently fall back to a cookie.
  return /^Bearer ([0-9a-f]{64})$/.exec(header)?.[1] ?? '';
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthorizedRequest>();
    const session = await this.auth.resolveSession(request.headers.cookie, bearerFromHeader(request.headers.authorization));
    if (!session) throw new UnauthorizedException('Sign in to continue');
    request.authUser = session.user;
    request.authSessionId = session.id;
    return true;
  }
}

@Controller('api/auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  async register(@Body() input: unknown, @Res({ passthrough: true }) res: Response) {
    const user = await this.auth.register(input);
    const { token } = await this.auth.login({ identity: user.email, password: (input as any).password });
    setSessionCookie(res, token);
    return { user };
  }

  @Post('login')
  async login(@Body() input: unknown, @Res({ passthrough: true }) res: Response) {
    const { user, token } = await this.auth.login(input);
    setSessionCookie(res, token);
    return { user };
  }

  @Post('mobile/register')
  async mobileRegister(@Body() input: unknown) {
    const user = await this.auth.register(input);
    return this.auth.login({ identity: user.email, password: (input as any).password });
  }

  @Post('mobile/login')
  mobileLogin(@Body() input: unknown) { return this.auth.login(input); }

  @UseGuards(AuthGuard)
  @Get('me')
  me(@Req() request: AuthorizedRequest) { return { user: request.authUser }; }

  @UseGuards(AuthGuard)
  @Post('logout')
  async logout(@Req() request: AuthorizedRequest, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(request.headers.cookie, bearerFromHeader(request.headers.authorization));
    res.clearCookie(SID, cookieSettings());
    return { ok: true };
  }
}
