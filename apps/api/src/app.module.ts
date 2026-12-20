import { Module } from '@nestjs/common';
import { AuthController, AuthGuard, AuthService } from './auth';
import { ChatController, ChatService } from './chat';
import { ChatGateway } from './gateway';
import { PrismaModule } from './prisma';
import { PushController, PushService } from './push';
import { MediaController } from './media';
import { Controller, Get } from '@nestjs/common';

@Controller('api')
class HealthController {
  @Get('health') health() { return { ok: true, app: 'uzbekgram-api' }; }
}

@Module({
  imports: [PrismaModule],
  controllers: [HealthController, AuthController, ChatController, MediaController, PushController],
  providers: [AuthService, AuthGuard, ChatService, ChatGateway, PushService],
})
export class AppModule {}
