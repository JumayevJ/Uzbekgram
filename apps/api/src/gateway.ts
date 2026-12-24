import { Logger, OnModuleDestroy } from '@nestjs/common';
import { ConnectedSocket, MessageBody, OnGatewayConnection, OnGatewayDisconnect, OnGatewayInit, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Namespace, Socket } from 'socket.io';
import { AuthService } from './auth';
import { ChatService } from './chat';
import { PushService } from './push';
import { PrismaService } from './prisma';

const origin = process.env.WEB_ORIGIN ?? 'http://localhost:3000';

@WebSocketGateway({ namespace: '/chat', cors: { origin, credentials: true } })
export class ChatGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy {
  @WebSocketServer() server!: Namespace;
  private readonly logger = new Logger(ChatGateway.name);
  private readonly clients = new Map<string, Set<string>>();
  private activityTimer?: ReturnType<typeof setInterval>;
  private activityWritePending = false;
  constructor(private readonly auth: AuthService, private readonly chats: ChatService, private readonly prisma: PrismaService, private readonly push: PushService) {}

  afterInit(namespace: Namespace) {
    // Persist observed activity periodically even if the process stops without a disconnect.
    this.activityTimer = setInterval(() => {
      if (this.activityWritePending || !this.clients.size) return;
      this.activityWritePending = true;
      void this.touchActivity([...this.clients.keys()], new Date()).finally(() => { this.activityWritePending = false; });
    }, 60_000);
    this.activityTimer.unref();
    // Socket.IO middleware completes before the client sees "connect".
    namespace.use(async (socket, next) => {
      try {
        const suppliedOrigin = socket.handshake.headers.origin;
        if (suppliedOrigin && suppliedOrigin !== origin) return next(new Error('Invalid origin'));
        const raw = socket.handshake.auth?.token;
        const token = raw === undefined ? undefined : typeof raw === 'string' ? raw : '';
        const session = await this.auth.resolveSession(socket.handshake.headers.cookie, token);
        if (!session) return next(new Error('Not authenticated'));
        socket.data.userId = session.userId;
        socket.data.tokenHash = session.tokenHash;
        socket.data.expiresAt = session.expiresAt.getTime();
        next();
      } catch { next(new Error('Authentication unavailable')); }
    });
    this.auth.sessionEvents.on('revoked', (tokenHash: string) => {
      namespace.in(`session:${tokenHash}`).disconnectSockets(true);
    });
    this.chats.activityPrivacyEvents.on('changed', (userId: string, visible: boolean) => {
      void this.publishPrivacyChange(userId, visible);
    });
  }

  onModuleDestroy() { if (this.activityTimer) clearInterval(this.activityTimer); }

  private async touchActivity(userIds: string[], at: Date) {
    if (!userIds.length) return;
    try {
      await this.prisma.user.updateMany({
        where: { id: { in: userIds }, deletedAt: null, OR: [{ lastSeen: null }, { lastSeen: { lt: at } }] },
        data: { lastSeen: at },
      });
    } catch { this.logger.warn('Could not persist user activity'); }
  }

  async handleConnection(socket: Socket) {
    try {
      const userId = this.userId(socket);
      await socket.join([`user:${userId}`, `session:${socket.data.tokenHash}`]);
      if (!socket.connected) return;
      // Recheck after joining so a concurrent logout cannot leave a stale room.
      if (!(await this.auth.resolveSession(socket.handshake.headers.cookie, socket.handshake.auth?.token))) return socket.disconnect(true);
      if (!socket.connected) return;
      const expiresIn = Math.max(0, socket.data.expiresAt - Date.now());
      socket.data.expiryTimer = setTimeout(() => socket.disconnect(true), expiresIn);
      let ids = this.clients.get(userId);
      if (!ids) { ids = new Set(); this.clients.set(userId, ids); }
      const first = ids.size === 0;
      ids.add(socket.id);
      const now = new Date();
      if (first) void this.touchActivity([userId], now);
      const peers = await this.chats.peers(userId);
      const visible = peers.length ? await this.prisma.user.findMany({ where: { id: { in: peers }, showActivity: true, deletedAt: null }, select: { id: true } }) : [];
      const allowed = new Set(visible.map(user => user.id));
      socket.emit('presence:snapshot', Object.fromEntries(peers.map(id => [id, allowed.has(id) && this.clients.has(id)])));
      if (first) await this.publishPresence(userId, true, now);
    } catch {
      this.logger.warn('WebSocket connection denied');
      socket.disconnect(true);
    }
  }

  async handleDisconnect(socket: Socket) {
    clearTimeout(socket.data.expiryTimer);
    const userId: string | undefined = socket.data.userId;
    if (!userId) return;
    const ids = this.clients.get(userId);
    if (!ids) return;
    ids.delete(socket.id);
    if (!ids.size) {
      this.clients.delete(userId);
      const now = new Date();
      await this.touchActivity([userId], now);
      await this.publishPresence(userId, false, now);
    }
  }

  private async publishPresence(userId: string, online: boolean, lastSeen: Date) {
    try {
      const user = await this.prisma.user.findFirst({ where: { id: userId, deletedAt: null, showActivity: true }, select: { id: true } });
      if (!user) return;
      const peers = await this.chats.peers(userId);
      // A reconnect may have happened while the database query was in flight.
      if (this.clients.has(userId) !== online) return;
      for (const peerId of peers) this.server.to(`user:${peerId}`).emit('presence:update', { userId, online, lastSeen: lastSeen.toISOString() });
    } catch { this.logger.warn('Could not publish user presence'); }
  }

  private async publishPrivacyChange(userId: string, visible: boolean) {
    try {
      const user = await this.prisma.user.findFirst({ where: { id: userId, deletedAt: null }, select: { showActivity: true, lastSeen: true } });
      if (!user || user.showActivity !== visible) return;
      const peers = await this.chats.peers(userId);
      for (const peerId of peers) this.server.to(`user:${peerId}`).emit('presence:update', {
        userId, online: visible && this.clients.has(userId), lastSeen: visible ? user.lastSeen?.toISOString() ?? null : null,
      });
    } catch { this.logger.warn('Could not publish activity privacy change'); }
  }

  private userId(socket: Socket): string {
    if (!socket.data.userId || socket.data.expiresAt <= Date.now()) throw new Error('Not authenticated');
    return socket.data.userId;
  }

  private limited(socket: Socket) {
    const now = Date.now();
    const history: number[] = (socket.data.history ?? []).filter((at: number) => now - at < 3000);
    if (history.length >= 12) throw new Error('Slow down and try again');
    history.push(now);
    socket.data.history = history;
  }

  publishNew(message: {conversationId: string; senderId: string}, members: string[]) {
    void this.push.notify(members.filter(id => id !== message.senderId));
    for (const memberId of members) {
      this.server.to(`user:${memberId}`).emit('message:new', message);
      this.server.to(`user:${memberId}`).emit('conversation:update', { id: message.conversationId });
    }
  }

  @SubscribeMessage('message:send')
  async send(@ConnectedSocket() socket: Socket, @MessageBody() payload: unknown) {
    try {
      this.limited(socket);
      const me = this.userId(socket);
      const { message, isNew, members } = await this.chats.send(me, payload);
      if (isNew) this.publishNew(message, members);
      return { ok: true, message };
    } catch (error: any) { return { ok: false, error: error?.getStatus?.() < 500 ? error.message : 'Message failed' }; }
  }

  @SubscribeMessage('message:reaction')
  async reaction(@ConnectedSocket() socket: Socket, @MessageBody() payload: unknown) {
    try {
      this.limited(socket);
      const { event, members } = await this.chats.react(this.userId(socket), payload);
      for (const member of members) this.server.to(`user:${member}`).emit('message:reaction', event);
      return { ok: true };
    } catch (error: any) { return { ok: false, error: error?.getStatus?.() < 500 ? error.message : 'Reaction failed' }; }
  }

  @SubscribeMessage('message:edit')
  async edit(@ConnectedSocket() socket: Socket, @MessageBody() payload: unknown) {
    return this.changeMessage(socket, payload, 'edit');
  }

  @SubscribeMessage('message:delete')
  async delete(@ConnectedSocket() socket: Socket, @MessageBody() payload: unknown) {
    return this.changeMessage(socket, payload, 'delete');
  }

  private async changeMessage(socket: Socket, payload: unknown, action: 'edit' | 'delete') {
    try {
      this.limited(socket);
      const {message, members} = await this.chats.changeMessage(this.userId(socket), payload, action);
      for (const member of members) {
        this.server.to(`user:${member}`).emit('message:updated', message);
        this.server.to(`user:${member}`).emit('conversation:update', { id: message.conversationId });
      }
      return { ok: true, message };
    } catch (error: any) {
      return { ok: false, error: error?.getStatus?.() < 500 ? error.message : 'Message update failed' };
    }
  }

  @SubscribeMessage('message:delivered')
  async delivered(@ConnectedSocket() socket: Socket, @MessageBody() input: any) {
    return this.updateReceipt(socket, input?.messageId, 'delivered');
  }

  @SubscribeMessage('message:read')
  async read(@ConnectedSocket() socket: Socket, @MessageBody() input: any) {
    return this.updateReceipt(socket, input?.messageId, 'read');
  }

  private async updateReceipt(socket: Socket, messageId: unknown, kind: 'read' | 'delivered') {
    try {
      const { senderId, ...event } = await this.chats.receipt(this.userId(socket), messageId, kind);
      if (event.changed) this.server.to(`user:${senderId}`).emit('message:receipt', event);
      if (kind === 'read' && event.changed) this.server.to(`user:${event.userId}`).emit('conversation:update', {});
      return { ok: true };
    } catch (error: any) { return { ok: false, error: error?.message ?? 'Receipt failed' }; }
  }

  @SubscribeMessage('typing:update')
  async typing(@ConnectedSocket() socket: Socket, @MessageBody() payload: any) {
    try {
      const me = this.userId(socket);
      const conversationId = payload?.conversationId;
      if (typeof conversationId !== 'string') throw new Error('Invalid conversation');
      await this.chats.requireMember(me, conversationId);
      const members = await this.prisma.conversationMember.findMany({ where: { conversationId }, select: { userId: true } });
      for (const member of members) if (member.userId !== me) {
        this.server.to(`user:${member.userId}`).emit('typing:update', { conversationId, userId: me, typing: payload?.typing === true });
      }
      return { ok: true };
    } catch { return { ok: false }; }
  }
}
