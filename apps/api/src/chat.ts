import {
  BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, HttpException, Injectable,
  NotFoundException, Param, Patch, Post, Query, Req, UseGuards,
} from '@nestjs/common';
import { PrismaService } from './prisma';
import { AuthGuard, AuthorizedRequest } from './auth';

const PUBLIC_PROFILE = { id: true, username: true, firstName: true, lastName: true, bio: true, avatarUrl: true, lastSeen: true } as const;
const MESSAGE_INCLUDES = {
  sender: { select: { id: true, username: true, firstName: true, avatarUrl: true } },
  replyTo: { select: { id: true, senderId: true, content: true, deletedAt: true } },
  attachment: { select: { mime: true, size: true } },
  reactions: { select: { userId: true, emoji: true } },
  receipts: { select: { userId: true, deliveredAt: true, readAt: true } },
} as const;
const asId = (value: unknown) => {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) throw new BadRequestException('Invalid identifier');
  return value;
};

@Injectable()
export class ChatService {
  private readonly profileWrites = new Map<string, { count: number; expires: number }>();
  private readonly communityWrites = new Map<string, { count: number; expires: number }>();
  constructor(private readonly prisma: PrismaService) {}

  private limitCommunityWrite(userId: string) {
    const now = Date.now();
    for (const [key, current] of this.communityWrites) if (current.expires <= now) this.communityWrites.delete(key);
    const current = this.communityWrites.get(userId) ?? { count: 0, expires: now + 5 * 60_000 };
    if (current.count >= 20) throw new HttpException('Juda ko‘p urinish. Birozdan keyin qayta urinib ko‘ring.', 429);
    current.count++;
    this.communityWrites.set(userId, current);
  }

  async searchUsers(me: string, raw: unknown) {
    const q = String(raw ?? '').trim().slice(0, 50);
    if (q.length < 2) return [];
    return this.prisma.user.findMany({
      where: { id: { not: me }, OR: [
        { username: { contains: q, mode: 'insensitive' } },
        { firstName: { contains: q, mode: 'insensitive' } },
        { lastName: { contains: q, mode: 'insensitive' } },
      ], deletedAt: null },
      select: PUBLIC_PROFILE,
      orderBy: { username: 'asc' }, take: 20,
    });
  }

  async publicProfile(rawUsername: unknown) {
    if (typeof rawUsername !== 'string' || rawUsername.length > 24) throw new NotFoundException('Profil topilmadi.');
    const username = rawUsername.trim().replace(/^@/, '').toLowerCase();
    const user = await this.prisma.user.findFirst({
      where: { username, deletedAt: null },
      select: { id: true, username: true, firstName: true, lastName: true, bio: true, avatarUrl: true, lastSeen: true, createdAt: true },
    });
    if (!user) throw new NotFoundException('Profil topilmadi.');
    return user;
  }

  async usernameAvailability(me: string, raw: unknown) {
    if (typeof raw !== 'string') throw new BadRequestException('Username noto‘g‘ri.');
    const username = raw.trim().toLowerCase();
    if (!/^[a-z0-9_]{5,24}$/.test(username)) throw new BadRequestException('Username 5–24 ta lotin harfi, raqam yoki pastki chiziqdan iborat bo‘lsin.');
    const existing = await this.prisma.user.findFirst({ where: { username, deletedAt: null }, select: { id: true } });
    return { available: !existing || existing.id === me };
  }

  async updateProfile(me: string, input: any) {
    const now = Date.now();
    for (const [key, window] of this.profileWrites) if (window.expires <= now) this.profileWrites.delete(key);
    const window = this.profileWrites.get(me) ?? { count: 0, expires: now + 5 * 60_000 };
    if (window.count >= 30) throw new HttpException('Juda ko‘p urinish. Birozdan keyin qayta urinib ko‘ring.', 429);
    window.count++;
    this.profileWrites.set(me, window);
    if (!input || typeof input !== 'object') throw new BadRequestException('Invalid profile');
    const data: { username?: string; firstName?: string; lastName?: string; bio?: string } = {};
    if (input.username !== undefined) {
      if (typeof input.username !== 'string') throw new BadRequestException('Username noto‘g‘ri.');
      const username = input.username.trim().toLowerCase();
      const valid = /^[a-z0-9_]{5,24}$/.test(username);
      const legacyCurrent = !valid && /^[a-z0-9_]{3,4}$/.test(username)
        ? await this.prisma.user.findUnique({ where: { id: me }, select: { username: true } })
        : null;
      if (!valid && legacyCurrent?.username !== username) {
        throw new BadRequestException('Username 5–24 ta lotin harfi, raqam yoki pastki chiziqdan iborat bo‘lsin.');
      }
      data.username = username;
    }
    if (input.firstName !== undefined) {
      if (typeof input.firstName !== 'string' || !input.firstName.trim() || input.firstName.length > 60) throw new BadRequestException('Invalid first name');
      data.firstName = input.firstName.trim();
    }
    if (input.lastName !== undefined) {
      if (typeof input.lastName !== 'string' || input.lastName.length > 60) throw new BadRequestException('Invalid last name');
      data.lastName = input.lastName.trim();
    }
    if (input.bio !== undefined) {
      if (typeof input.bio !== 'string' || input.bio.length > 240) throw new BadRequestException('Bio must be 240 characters or less');
      data.bio = input.bio.trim();
    }
    if (!Object.keys(data).length) throw new BadRequestException('No editable values provided');
    try {
      return await this.prisma.user.update({ where: { id: me }, data, select: PUBLIC_PROFILE });
    } catch (error: unknown) {
      // The database unique constraint also covers simultaneous rename requests.
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
        throw new ConflictException('Bu username band. Boshqasini tanlang.');
      }
      throw error;
    }
  }

  async requireMember(userId: string, conversationId: string) {
    const row = await this.prisma.conversationMember.findUnique({ where: { conversationId_userId: { conversationId: asId(conversationId), userId } }, include: { conversation: true } });
    if (!row) throw new ForbiddenException('Conversation not accessible');
    return row;
  }

  async direct(me: string, otherIdRaw: unknown) {
    const otherId = asId(otherIdRaw);
    if (me === otherId) throw new BadRequestException('Cannot message yourself');
    const exists = await this.prisma.user.findFirst({ where: { id: otherId, deletedAt: null }, select: { id: true } });
    if (!exists) throw new NotFoundException('User not found');
    const pairKey = [me, otherId].sort().join(':');
    try {
      const conversation = await this.prisma.conversation.upsert({
        where: { pairKey },
        create: { pairKey, members: { create: [{ userId: me }, { userId: otherId }] } },
        update: {},
      });
      return { id: conversation.id };
    } catch (error: any) {
      // Concurrent requests can hit the unique pair key at the same time.
      if (error.code !== 'P2002') throw error;
      const conversation = await this.prisma.conversation.findUnique({ where: { pairKey } });
      if (!conversation) throw error;
      return { id: conversation.id };
    }
  }

  async createGroup(me: string, input: any) {
    this.limitCommunityWrite(me);
    const name = typeof input?.name === 'string' ? input.name.trim() : '';
    const description = typeof input?.description === 'string' ? input.description.trim() : '';
    if (name.length < 2 || name.length > 80) throw new BadRequestException('Guruh nomi 2–80 belgidan iborat bo‘lsin.');
    if (description.length > 300) throw new BadRequestException('Guruh tavsifi 300 belgidan oshmasin.');
    if (!Array.isArray(input?.userIds) || input.userIds.length < 1 || input.userIds.length > 49) throw new BadRequestException('Guruhga kamida bitta va ko‘pi bilan 49 ta a’zo qo‘shing.');
    const requested: string[] = Array.from(new Set<string>((input.userIds as unknown[]).map((id: unknown) => asId(id)))).filter(id => id !== me);
    if (!requested.length) throw new BadRequestException('Guruhda sizdan tashqari kamida bitta a’zo bo‘lsin.');
    const users = await this.prisma.user.findMany({ where: { id: { in: requested }, deletedAt: null }, select: { id: true } });
    if (users.length !== requested.length) throw new NotFoundException('Tanlangan foydalanuvchilardan biri topilmadi.');
    const conversation = await this.prisma.conversation.create({ data: {
      type: 'GROUP', name, description, createdById: me,
      members: { create: [{ userId: me, role: 'OWNER' }, ...requested.map(userId => ({ userId, role: 'MEMBER' as const }))] },
    }, select: { id: true } });
    return conversation;
  }

  async createChannel(me: string, input: any) {
    this.limitCommunityWrite(me);
    const name = typeof input?.name === 'string' ? input.name.trim() : '';
    const description = typeof input?.description === 'string' ? input.description.trim() : '';
    if (name.length < 2 || name.length > 80) throw new BadRequestException('Kanal nomi 2–80 belgidan iborat bo‘lsin.');
    if (description.length > 300) throw new BadRequestException('Kanal tavsifi 300 belgidan oshmasin.');
    const channel = await this.prisma.conversation.create({ data: {
      type: 'CHANNEL', name, description, createdById: me,
      members: { create: { userId: me, role: 'OWNER' } },
    }, select: { id: true } });
    return channel;
  }

  async listChannels(me: string, rawPage: unknown) {
    const page = Math.max(1, Math.min(10_000, Number.parseInt(String(rawPage ?? '1'), 10) || 1));
    const rows = await this.prisma.conversation.findMany({
      where: { type: 'CHANNEL' },
      select: {
        id: true, name: true, description: true, createdById: true, updatedAt: true,
        creator: { select: { id: true, username: true, firstName: true, lastName: true } },
        members: { where: { userId: me }, select: { userId: true } },
        _count: { select: { members: true, messages: true } },
      },
      orderBy: { updatedAt: 'desc' }, skip: (page - 1) * 30, take: 30,
    });
    return rows.map(row => ({
      id: row.id, name: row.name ?? 'Kanal', description: row.description, createdById: row.createdById,
      creator: row.creator, memberCount: row._count.members, messageCount: row._count.messages, isMember: row.members.length > 0,
    }));
  }

  async joinChannel(me: string, rawId: unknown) {
    this.limitCommunityWrite(me);
    const id = asId(rawId);
    const channel = await this.prisma.conversation.findFirst({ where: { id, type: 'CHANNEL' }, select: { id: true } });
    if (!channel) throw new NotFoundException('Kanal topilmadi.');
    await this.prisma.conversationMember.upsert({
      where: { conversationId_userId: { conversationId: id, userId: me } },
      create: { conversationId: id, userId: me, role: 'MEMBER' }, update: {},
    });
    return { id };
  }

  async leaveConversation(me: string, rawId: unknown) {
    this.limitCommunityWrite(me);
    const id = asId(rawId);
    const member = await this.requireMember(me, id);
    if (member.conversation.type === 'DIRECT') throw new BadRequestException('Shaxsiy suhbatni ro‘yxatdan olib tashlab bo‘lmaydi.');
    if (member.role === 'OWNER' && member.conversation.type === 'CHANNEL') throw new ForbiddenException('Kanal egasi chiqishdan oldin kanal egaligini o‘tkazishi kerak.');
    await this.prisma.$transaction(async tx => {
      if (member.role === 'OWNER') {
        const nextOwner = await tx.conversationMember.findFirst({
          where: { conversationId: id, userId: { not: me }, user: { deletedAt: null } },
          orderBy: { joinedAt: 'asc' }, select: { userId: true },
        });
        if (!nextOwner) throw new ForbiddenException('Guruhda faol boshqa a’zo yo‘q. Hozircha guruhdan chiqib bo‘lmaydi.');
        await tx.conversation.update({ where: { id }, data: { createdById: nextOwner.userId } });
        await tx.conversationMember.update({ where: { conversationId_userId: { conversationId: id, userId: me } }, data: { role: 'MEMBER' } });
        await tx.conversationMember.update({ where: { conversationId_userId: { conversationId: id, userId: nextOwner.userId } }, data: { role: 'OWNER' } });
      }
      await tx.conversationMember.delete({ where: { conversationId_userId: { conversationId: id, userId: me } } });
    });
    return { ok: true };
  }

  async listConversations(me: string) {
    const conversations = await this.prisma.conversation.findMany({
      where: { members: { some: { userId: me } } },
      include: {
        members: { include: { user: { select: PUBLIC_PROFILE } } },
        messages: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1, include: MESSAGE_INCLUDES },
      },
      orderBy: { updatedAt: 'desc' }, take: 50,
    });
    const ids = conversations.map(c => c.id);
    const unseen = ids.length ? await this.prisma.messageReceipt.findMany({
      where: { userId: me, readAt: null, message: { conversationId: { in: ids }, deletedAt: null } },
      select: { message: { select: { conversationId: true } } },
    }) : [];
    const unread = new Map<string, number>();
    for (const receipt of unseen) unread.set(receipt.message.conversationId, (unread.get(receipt.message.conversationId) ?? 0) + 1);
    return conversations.map(c => ({
      id: c.id, updatedAt: c.updatedAt,
      type: c.type, name: c.name, description: c.description, createdById: c.createdById,
      memberCount: c.members.length, isOwner: c.createdById === me,
      members: c.members.map(member => ({ ...member.user, role: member.role })),
      peer: c.members.find(m => m.userId !== me)?.user ?? c.members.find(m => m.userId === me)?.user ?? null,
      lastMessage: c.messages[0] ?? null,
      unreadCount: unread.get(c.id) ?? 0,
    }));
  }

  async messages(me: string, conversationId: string, before?: string) {
    await this.requireMember(me, conversationId);
    if (before) {
      const cursor = await this.prisma.message.findFirst({ where: { id: asId(before), conversationId }, select: { id: true } });
      if (!cursor) throw new BadRequestException('Invalid message cursor');
    }
    const limit = 40;
    const rows = await this.prisma.message.findMany({
      where: { conversationId },
      include: MESSAGE_INCLUDES,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
      ...(before ? { cursor: { id: before }, skip: 1 } : {}),
    });
    return { messages: rows.reverse(), nextCursor: rows.length === limit ? rows[0].id : null };
  }

  async searchMessages(me: string, conversationId: string, raw: unknown) {
    await this.requireMember(me, conversationId);
    if (typeof raw !== 'string' || raw.trim().length < 2 || raw.length > 100) throw new BadRequestException('Search must contain 2–100 characters');
    // Escape LIKE wildcards so user input is treated as literal text.
    const q = raw.trim().replace(/[\\%_]/g, '\\$&');
    return this.prisma.message.findMany({
      where: { conversationId, deletedAt: null, content: { contains: q, mode: 'insensitive' } },
      include: MESSAGE_INCLUDES,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 50,
    });
  }

  async react(me: string, input: any) {
    const id = asId(input?.messageId);
    const emoji = input?.emoji;
    if (emoji !== null && (typeof emoji !== 'string' || !['👍','❤️','😂','🔥','😮','😢'].includes(emoji))) throw new BadRequestException('Invalid reaction');
    const original = await this.prisma.message.findUnique({ where: { id }, select: { conversationId: true } });
    if (!original) throw new ForbiddenException('Message not accessible');
    await this.requireMember(me, original.conversationId);
    const event = await this.prisma.$transaction(async tx => {
      // Serialize with message deletion; a tombstone cannot acquire reactions.
      const rows = await tx.$queryRaw<{deletedAt: Date | null}[]>`SELECT "deletedAt" FROM "Message" WHERE "id" = ${id}::uuid FOR UPDATE`;
      if (!rows.length || rows[0].deletedAt) throw new BadRequestException('Message deleted');
      if (emoji === null) await tx.messageReaction.deleteMany({ where: { messageId: id, userId: me } });
      else await tx.messageReaction.upsert({
        where: { messageId_userId: { messageId: id, userId: me } },
        create: { messageId: id, userId: me, emoji }, update: { emoji },
      });
      return { messageId: id, conversationId: original.conversationId, userId: me, emoji };
    });
    const members = await this.prisma.conversationMember.findMany({ where: { conversationId: original.conversationId }, select: { userId: true } });
    return { event, members: members.map(m => m.userId) };
  }

  async send(me: string, input: any, attachment?: {mime: string; size: number; data: Buffer}) {
    const conversationId = asId(input?.conversationId);
    const clientId = asId(input?.clientId);
    const content = input?.content;
    if (typeof content !== 'string' || !content.trim() || content.length > 4096) throw new BadRequestException('Message must contain 1–4096 characters');
    const membership = await this.requireMember(me, conversationId);
    if (membership.conversation.type === 'CHANNEL' && membership.conversation.createdById !== me) {
      throw new ForbiddenException('Kanalga faqat uning egasi post joylay oladi.');
    }
    const key = { conversationId_senderId_clientId: { conversationId, senderId: me, clientId } };
    const already = await this.prisma.message.findUnique({ where: key, include: MESSAGE_INCLUDES });
    if (already) return { message: already, isNew: false, members: [] as string[] };
    const replyToId = input?.replyToId == null ? null : asId(input.replyToId);
    if (replyToId) {
      const target = await this.prisma.message.findFirst({ where: { id: replyToId, conversationId, deletedAt: null }, select: { id: true } });
      if (!target) throw new BadRequestException('Invalid reply target');
    }
    const members = await this.prisma.conversationMember.findMany({ where: { conversationId }, select: { userId: true } });
    try {
      const message = await this.prisma.$transaction(async tx => {
        const saved = await tx.message.create({
          data: {
            conversationId, senderId: me, clientId, content: content.trim(), replyToId,
            ...(attachment ? { attachment: { create: {...attachment, data: Uint8Array.from(attachment.data)} } } : {}),
            receipts: { create: members.filter(m => m.userId !== me).map(m => ({ userId: m.userId })) },
          },
          include: MESSAGE_INCLUDES,
        });
        await tx.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
        return saved;
      });
      return { message, isNew: true, members: members.map(m => m.userId) };
    } catch (error: any) {
      if (error.code === 'P2002') {
        const existing = await this.prisma.message.findUnique({ where: key, include: MESSAGE_INCLUDES });
        if (existing) return { message: existing, isNew: false, members: [] as string[] };
      }
      throw error;
    }
  }

  async changeMessage(me: string, input: any, action: 'edit' | 'delete') {
    const id = asId(input?.messageId);
    const original = await this.prisma.message.findUnique({ where: { id }, select: { conversationId: true, senderId: true, deletedAt: true } });
    if (!original || original.senderId !== me) throw new ForbiddenException('Message not accessible');
    await this.requireMember(me, original.conversationId);
    if (original.deletedAt) throw new BadRequestException('Message already deleted');
    const content = input?.content;
    if (action === 'edit' && (typeof content !== 'string' || !content.trim() || content.length > 4096)) throw new BadRequestException('Invalid message');
    const message = await this.prisma.$transaction(async tx => {
      const result = await tx.message.updateMany({
        where: { id, senderId: me, deletedAt: null },
        data: action === 'delete' ? { content: '', deletedAt: new Date() } : { content: content.trim(), editedAt: new Date() },
      });
      if (!result.count) throw new BadRequestException('Message already deleted');
      if (action === 'delete') {
        await tx.messageReaction.deleteMany({ where: { messageId: id } });
        await tx.messageAttachment.deleteMany({ where: { messageId: id } });
      }
      return tx.message.findUniqueOrThrow({ where: { id }, include: MESSAGE_INCLUDES });
    });
    const members = await this.prisma.conversationMember.findMany({ where: { conversationId: message.conversationId }, select: { userId: true } });
    return { message, members: members.map(member => member.userId) };
  }

  async receipt(me: string, messageIdRaw: unknown, kind: 'delivered' | 'read') {
    const messageId = asId(messageIdRaw);
    const receipt = await this.prisma.messageReceipt.findUnique({
      where: { messageId_userId: { messageId, userId: me } },
      include: { message: { select: { senderId: true, conversationId: true } } },
    });
    if (!receipt) throw new ForbiddenException('Message not accessible');
    const now = new Date();
    // Atomic conditional updates prevent concurrent receipts from regressing.
    const delivered = await this.prisma.messageReceipt.updateMany({
      where: { id: receipt.id, deliveredAt: null }, data: { deliveredAt: now },
    });
    const read = kind === 'read' ? await this.prisma.messageReceipt.updateMany({
      where: { id: receipt.id, readAt: null }, data: { readAt: now },
    }) : { count: 0 };
    return { messageId, userId: me, kind, senderId: receipt.message.senderId, changed: delivered.count > 0 || read.count > 0 };
  }

  async peers(me: string) {
    const rows = await this.prisma.conversationMember.findMany({
      where: { conversation: { type: 'DIRECT', members: { some: { userId: me } } }, userId: { not: me } },
      select: { userId: true }, distinct: ['userId'],
    });
    return rows.map(row => row.userId);
  }
}

@UseGuards(AuthGuard)
@Controller('api')
export class ChatController {
  constructor(private readonly chats: ChatService) {}

  private validateOrigin(req: AuthorizedRequest) {
    const origin = req.headers.origin;
    if (origin && origin !== (process.env.WEB_ORIGIN ?? 'http://localhost:3000')) throw new ForbiddenException('So‘rov manbasini tasdiqlab bo‘lmadi.');
  }

  @Get('users/search')
  search(@Req() req: AuthorizedRequest, @Query('q') q?: string) { return this.chats.searchUsers(req.authUser.id, q); }

  @Get('users/username-availability')
  usernameAvailability(@Req() req: AuthorizedRequest, @Query('username') username?: string) {
    return this.chats.usernameAvailability(req.authUser.id, username);
  }

  @Get('users/profile/:username')
  publicProfile(@Param('username') username: string) { return this.chats.publicProfile(username); }

  @Patch('users/me')
  profile(@Req() req: AuthorizedRequest, @Body() body: unknown) { return this.chats.updateProfile(req.authUser.id, body); }

  @Post('conversations/direct')
  direct(@Req() req: AuthorizedRequest, @Body() body: any) { return this.chats.direct(req.authUser.id, body?.userId); }

  @Post('groups')
  group(@Req() req: AuthorizedRequest, @Body() body: unknown) { this.validateOrigin(req); return this.chats.createGroup(req.authUser.id, body); }

  @Post('channels')
  channel(@Req() req: AuthorizedRequest, @Body() body: unknown) { this.validateOrigin(req); return this.chats.createChannel(req.authUser.id, body); }

  @Get('channels')
  channels(@Req() req: AuthorizedRequest, @Query('page') page?: string) { return this.chats.listChannels(req.authUser.id, page); }

  @Post('channels/:id/join')
  joinChannel(@Req() req: AuthorizedRequest, @Param('id') id: string) { this.validateOrigin(req); return this.chats.joinChannel(req.authUser.id, id); }

  @Post('conversations/:id/leave')
  leave(@Req() req: AuthorizedRequest, @Param('id') id: string) { this.validateOrigin(req); return this.chats.leaveConversation(req.authUser.id, id); }

  @Get('conversations')
  list(@Req() req: AuthorizedRequest) { return this.chats.listConversations(req.authUser.id); }

  @Get('conversations/:id/messages/search')
  searchMessages(@Req() req: AuthorizedRequest, @Param('id') id: string, @Query('q') q?: string) {
    return this.chats.searchMessages(req.authUser.id, id, q);
  }

  @Get('conversations/:id/messages')
  messages(@Req() req: AuthorizedRequest, @Param('id') id: string, @Query('before') before?: string) {
    return this.chats.messages(req.authUser.id, id, before);
  }
}
