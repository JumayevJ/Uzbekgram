import {
  BadRequestException, Body, CanActivate, ConflictException, Controller, ExecutionContext,
  ForbiddenException, Get, HttpException, Injectable, NotFoundException, Param, Patch,
  Post, Query, Req, UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthGuard, AuthService, AuthorizedRequest } from './auth';
import { PrismaService } from './prisma';

const OWNER_EMAIL = (process.env.UZBEKGRAM_OWNER_EMAIL ?? 'jumayevdev@gmail.com').trim().toLowerCase();
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ADMIN_MESSAGE = {
  id: true, conversationId: true, senderId: true, content: true, createdAt: true, editedAt: true, deletedAt: true,
  sender: { select: { id: true, username: true, firstName: true, lastName: true, avatarUrl: true } },
  attachment: { select: { mime: true, size: true } },
  replyTo: { select: { id: true, content: true, deletedAt: true } },
} as const;

@Injectable()
export class OwnerGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<AuthorizedRequest>();
    if (req.authUser?.email?.toLowerCase() !== OWNER_EMAIL) throw new ForbiddenException('Admin panel faqat loyiha egasi uchun.');
    return true;
  }
}

@Injectable()
export class AdminService {
  private readonly limits = new Map<string, { count: number; expires: number }>();
  constructor(private readonly prisma: PrismaService, private readonly auth: AuthService) {}

  private limit(actorId: string) {
    const now = Date.now();
    for (const [key, value] of this.limits) if (value.expires <= now) this.limits.delete(key);
    const current = this.limits.get(actorId) ?? { count: 0, expires: now + 5 * 60_000 };
    if (current.count >= 50) throw new HttpException('Admin amallari limiti tugadi. Keyinroq urinib ko‘ring.', 429);
    current.count++;
    this.limits.set(actorId, current);
  }

  private log(actorUserId: string, action: string, targetUserId?: string, conversationId?: string) {
    return this.prisma.adminAuditLog.create({ data: { actorUserId, action, targetUserId, conversationId } });
  }

  async open(actorId: string) {
    await this.log(actorId, 'admin_panel_open');
    return { owner: true, email: OWNER_EMAIL };
  }

  async privacyNotice() {
    const notice = await this.prisma.privacyNotice.findUnique({ where: { id: 'public' }, select: { content: true, updatedAt: true } });
    return notice ?? { content: '', updatedAt: null };
  }

  async savePrivacyNotice(actorId: string, body: unknown) {
    this.limit(actorId);
    const content = typeof body === 'object' && body !== null && 'content' in body ? body.content : undefined;
    if (typeof content !== 'string' || content.trim().length > 4000) throw new BadRequestException('Matn 4000 belgidan oshmasin.');
    return this.prisma.$transaction(async tx => {
      const notice = await tx.privacyNotice.upsert({ where: { id: 'public' }, create: { id: 'public', content: content.trim() }, update: { content: content.trim() }, select: { content: true, updatedAt: true } });
      await tx.adminAuditLog.create({ data: { actorUserId: actorId, action: 'privacy_notice_updated' } });
      return notice;
    });
  }

  async overview(actorId: string) {
    this.limit(actorId);
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60_000);
    const [activeUsers, closedUsers, newUsers, groups, channels, conversations] = await this.prisma.$transaction([
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.user.count({ where: { deletedAt: { not: null } } }),
      this.prisma.user.count({ where: { deletedAt: null, createdAt: { gte: weekAgo } } }),
      this.prisma.conversation.count({ where: { type: 'GROUP' } }),
      this.prisma.conversation.count({ where: { type: 'CHANNEL' } }),
      this.prisma.conversation.count({ where: { type: 'DIRECT' } }),
    ]);
    return { activeUsers, closedUsers, newUsers, groups, channels, conversations, updatedAt: new Date().toISOString() };
  }

  async users(actorId: string, rawQuery: unknown, rawPage: unknown, status = 'all', sort = 'newest') {
    this.limit(actorId);
    if (!['all', 'active', 'closed'].includes(status) || !['newest', 'oldest', 'name'].includes(sort)) throw new BadRequestException('Filtr noto‘g‘ri.');
    const q = typeof rawQuery === 'string' ? rawQuery.trim().slice(0, 80) : '';
    const page = Math.max(1, Math.min(10_000, Number.parseInt(String(rawPage ?? '1'), 10) || 1));
    await this.log(actorId, 'user_list');
    return this.prisma.user.findMany({
      where: { ...(status === 'active' ? { deletedAt: null } : status === 'closed' ? { deletedAt: { not: null } } : {}), ...(q ? { OR: [
        { username: { contains: q.replace(/^@/, ''), mode: 'insensitive' } },
        { firstName: { contains: q, mode: 'insensitive' } },
        { lastName: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
      ] } : {}) },
      select: {
        id: true, email: true, username: true, firstName: true, lastName: true, createdAt: true, deletedAt: true, lastSeen: true, showActivity: true,
        _count: { select: { memberships: true, messages: true } },
      },
      orderBy: sort === 'name' ? [{ firstName: 'asc' }, { id: 'asc' }] : [{ createdAt: sort === 'oldest' ? 'asc' : 'desc' }, { id: 'asc' }], skip: (page - 1) * 12, take: 12,
    });
  }

  async updateUser(actorId: string, rawId: string, input: unknown) {
    this.limit(actorId);
    const id = this.id(rawId);
    if (!input || typeof input !== 'object') throw new BadRequestException('Foydalanuvchi ma’lumoti noto‘g‘ri.');
    const value = input as Record<string, unknown>;
    const data: { username?: string; firstName?: string; lastName?: string } = {};
    if (typeof value.username !== 'string' || typeof value.firstName !== 'string' || typeof value.lastName !== 'string') {
      throw new BadRequestException('Ism, familiya va username’ni to‘ldiring.');
    }
    const username = value.username.trim().replace(/^@/, '').toLowerCase();
    const firstName = value.firstName.trim();
    const lastName = value.lastName.trim();
    if (!/^[a-z0-9_]{1,24}$/.test(username)) throw new BadRequestException('Admin username’i 1–24 ta lotin harfi, raqam yoki pastki chiziqdan iborat bo‘lsin.');
    if (!firstName || firstName.length > 60 || lastName.length > 60) throw new BadRequestException('Ism 1–60, familiya esa 0–60 belgidan iborat bo‘lsin.');
    data.username = username; data.firstName = firstName; data.lastName = lastName;
    try {
      return await this.prisma.$transaction(async tx => {
        const target = await tx.user.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
        if (!target) throw new NotFoundException('Faol foydalanuvchi topilmadi.');
        const updated = await tx.user.update({ where: { id }, data, select: { id: true, username: true, firstName: true, lastName: true } });
        await tx.adminAuditLog.create({ data: { actorUserId: actorId, action: id === actorId ? 'owner_profile_edit' : 'user_profile_edit', targetUserId: id } });
        return updated;
      });
    } catch (error: any) {
      if (error?.code === 'P2002') throw new ConflictException('Bu username avval ishlatilgan. Boshqasini tanlang.');
      throw error;
    }
  }

  async claimUsername(actorId: string, rawUsername: unknown) {
    this.limit(actorId);
    if (typeof rawUsername !== 'string') throw new BadRequestException('Username noto‘g‘ri.');
    const username = rawUsername.trim().replace(/^@/, '').toLowerCase();
    if (!/^[a-z0-9_]{1,24}$/.test(username)) throw new BadRequestException('Username 1–24 ta lotin harfi, raqam yoki pastki chiziqdan iborat bo‘lsin.');
    const current = await this.prisma.user.findUnique({ where: { id: actorId }, select: { username: true } });
    if (current?.username === username) return { username, reassignedUsername: null };
    if (await this.prisma.usernameClaim.findUnique({ where: { name: username }, select: { name: true } })) {
      throw new ConflictException('Bu username avval ishlatilgan. Boshqasini tanlang.');
    }
    try {
      await this.prisma.$transaction(async tx => {
        await tx.user.update({ where: { id: actorId }, data: { username } });
        await tx.adminAuditLog.create({ data: { actorUserId: actorId, action: 'owner_username_claim', targetUserId: actorId } });
      });
    } catch (error: any) {
      if (error?.code === 'P2002') throw new ConflictException('Bu username avval ishlatilgan. Boshqasini tanlang.');
      throw error;
    }
    return { username, reassignedUsername: null };
  }

  async deleteUser(actorId: string, rawId: string) {
    this.limit(actorId);
    const id = this.id(rawId);
    if (id === actorId) throw new BadRequestException('Egasi akkauntini o‘chirish mumkin emas.');
    const target = await this.prisma.user.findFirst({ where: { id, deletedAt: null }, select: { id: true, email: true } });
    if (!target) throw new NotFoundException('Faol foydalanuvchi topilmadi.');
    const now = new Date();
    const username = `deleted_${id.replaceAll('-', '').slice(0, 14)}`;
    const sessions = await this.prisma.session.findMany({ where: { userId: id, revokedAt: null }, select: { tokenHash: true } });
    await this.prisma.$transaction(async tx => {
      const ownedConversations = await tx.conversation.findMany({
        where: { createdById: id },
        select: { id: true, members: { where: { userId: { not: id }, user: { deletedAt: null } }, orderBy: { joinedAt: 'asc' }, take: 1, select: { userId: true } } },
      });
      for (const conversation of ownedConversations) {
        const nextOwner = conversation.members[0];
        if (!nextOwner) continue;
        await tx.conversation.update({ where: { id: conversation.id }, data: { createdById: nextOwner.userId } });
        await tx.conversationMember.updateMany({ where: { conversationId: conversation.id, userId: id, role: 'OWNER' }, data: { role: 'MEMBER' } });
        await tx.conversationMember.update({ where: { conversationId_userId: { conversationId: conversation.id, userId: nextOwner.userId } }, data: { role: 'OWNER' } });
        await tx.adminAuditLog.create({ data: { actorUserId: actorId, action: 'conversation_owner_transfer_on_account_close', targetUserId: nextOwner.userId, conversationId: conversation.id } });
      }
      await tx.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: now } });
      await tx.pushDevice.deleteMany({ where: { session: { userId: id } } });
      await tx.emailOtpAttempt.deleteMany({ where: { email: target.email } });
      await tx.user.update({ where: { id }, data: {
        email: `removed+${id}@accounts.uzbekgram.invalid`, username, firstName: 'O‘chirilgan hisob', lastName: '',
        bio: '', avatarUrl: null, passwordHash: null, googleSubject: null, emailVerifiedAt: null, lastSeen: null, deletedAt: now,
      } });
      await tx.adminAuditLog.create({ data: { actorUserId: actorId, action: 'user_account_close', targetUserId: id } });
    });
    for (const session of sessions) this.auth.sessionEvents.emit('revoked', session.tokenHash);
    return { ok: true, historyPreserved: true };
  }

  async conversations(actorId: string, rawPage: unknown) {
    this.limit(actorId);
    const page = Math.max(1, Math.min(10_000, Number.parseInt(String(rawPage ?? '1'), 10) || 1));
    await this.log(actorId, 'conversation_list');
    return this.prisma.conversation.findMany({
      select: {
        id: true, type: true, name: true, updatedAt: true,
        members: { select: { user: { select: { id: true, username: true, firstName: true, lastName: true, deletedAt: true } } } },
        messages: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1, select: { createdAt: true } },
        _count: { select: { messages: true } },
      },
      orderBy: { updatedAt: 'desc' }, skip: (page - 1) * 30, take: 30,
    });
  }

  async messages(actorId: string, rawId: string, rawBefore: unknown) {
    this.limit(actorId);
    const conversationId = this.id(rawId);
    let before: string | undefined;
    if (rawBefore !== undefined && rawBefore !== '') {
      if (typeof rawBefore !== 'string') throw new BadRequestException('Xabar sahifasi noto‘g‘ri.');
      before = this.id(rawBefore);
    }
    const exists = await this.prisma.conversation.findUnique({ where: { id: conversationId }, select: { id: true } });
    if (!exists) throw new NotFoundException('Suhbat topilmadi.');
    if (before) {
      const cursor = await this.prisma.message.findFirst({ where: { id: before, conversationId }, select: { id: true } });
      if (!cursor) throw new BadRequestException('Xabar sahifasi noto‘g‘ri.');
    }
    await this.log(actorId, 'conversation_message_history_read', undefined, conversationId);
    const rows = await this.prisma.message.findMany({
      where: { conversationId }, select: ADMIN_MESSAGE,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 50,
      ...(before ? { cursor: { id: before }, skip: 1 } : {}),
    });
    return { messages: rows.reverse(), nextCursor: rows.length === 50 ? rows[0].id : null };
  }

  async audit(actorId: string, rawPage: unknown = 1, action = '') {
    this.limit(actorId);
    if (action && !/^[a-z_]{1,80}$/.test(action)) throw new BadRequestException('Amal filtri noto‘g‘ri.');
    const page = Math.max(1, Math.min(10_000, Number.parseInt(String(rawPage), 10) || 1));
    return this.prisma.adminAuditLog.findMany({
      where: action ? { action } : {},
      select: { id: true, action: true, targetUserId: true, conversationId: true, createdAt: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * 12, take: 12,
    });
  }

  private id(value: string) {
    if (!ID.test(value)) throw new BadRequestException('Identifikator noto‘g‘ri.');
    return value;
  }
}

@UseGuards(AuthGuard, OwnerGuard)
@Controller('api/admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  private verifyOrigin(req: Request) {
    if (req.headers.origin !== (process.env.WEB_ORIGIN ?? 'http://localhost:3000')) throw new ForbiddenException('So‘rov manbasini tasdiqlab bo‘lmadi.');
  }

  @Get('session') open(@Req() req: AuthorizedRequest) { return this.admin.open(req.authUser.id); }
  @Get('overview') overview(@Req() req: AuthorizedRequest) { return this.admin.overview(req.authUser.id); }
  @Get('privacy-notice') privacyNotice() { return this.admin.privacyNotice(); }
  @Patch('privacy-notice') savePrivacyNotice(@Req() req: AuthorizedRequest, @Body() body: unknown) {
    this.verifyOrigin(req); return this.admin.savePrivacyNotice(req.authUser.id, body);
  }
  @Get('users') users(@Req() req: AuthorizedRequest, @Query('q') q?: string, @Query('page') page?: string, @Query('status') status?: string, @Query('sort') sort?: string) { return this.admin.users(req.authUser.id, q, page, status, sort); }
  @Patch('users/:id') updateUser(@Req() req: AuthorizedRequest, @Param('id') id: string, @Body() body: unknown) {
    this.verifyOrigin(req); return this.admin.updateUser(req.authUser.id, id, body);
  }
  @Post('users/:id/close') deleteUser(@Req() req: AuthorizedRequest, @Param('id') id: string) {
    this.verifyOrigin(req); return this.admin.deleteUser(req.authUser.id, id);
  }
  @Post('username/claim') claimUsername(@Req() req: AuthorizedRequest, @Body() body: Record<string, unknown>) {
    this.verifyOrigin(req); return this.admin.claimUsername(req.authUser.id, body?.username);
  }
  @Get('conversations') conversations(@Req() req: AuthorizedRequest, @Query('page') page?: string) { return this.admin.conversations(req.authUser.id, page); }
  @Get('conversations/:id/messages') messages(@Req() req: AuthorizedRequest, @Param('id') id: string, @Query('before') before?: string) {
    return this.admin.messages(req.authUser.id, id, before);
  }
  @Get('audit') audit(@Req() req: AuthorizedRequest, @Query('page') page?: string, @Query('action') action?: string) { return this.admin.audit(req.authUser.id, page, action); }
}

@Controller('api/privacy-notice')
export class PrivacyNoticeController {
  constructor(private readonly admin: AdminService) {}
  @Get() get() { return this.admin.privacyNotice(); }
}
