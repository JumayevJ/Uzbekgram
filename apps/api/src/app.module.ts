import { Module } from '@nestjs/common';
import { AuthController, AuthGuard, AuthService } from './auth';
import { GoogleAuthController } from './google-auth';
import { ChatController, ChatService } from './chat';
import { ChatGateway } from './gateway';
import { PrismaModule, PrismaService } from './prisma';
import { PushController, PushService } from './push';
import { MediaController } from './media';
import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';

@Controller('api')
class HealthController {
  constructor(private readonly prisma: PrismaService) {}
  @Get('ready') async ready() {
    try { await this.prisma.$queryRaw`SELECT 1`; return { ok: true }; }
    catch { throw new ServiceUnavailableException('Database unavailable'); }
  }
  @Get('health') health() { return { ok: true, app: 'uzbekgram-api' }; }
}

@Module({
  imports: [PrismaModule],
  controllers: [HealthController, AuthController, GoogleAuthController, ChatController, MediaController, PushController],
  providers: [AuthService, AuthGuard, ChatService, ChatGateway, PushService],
})
export class AppModule {}
