import { Module } from '@nestjs/common';
import { AuthController, AuthGuard, AuthService } from './auth';
import { ChatController, ChatService } from './chat';
import { ChatGateway } from './gateway';
import { PrismaModule } from './prisma';
import { Controller, Get } from '@nestjs/common';

@Controller('api')
class HealthController {
  @Get('health') health() { return { ok: true, app: 'uzbekgram-api' }; }
}

@Module({
  imports: [PrismaModule],
  controllers: [HealthController, AuthController, ChatController],
  providers: [AuthService, AuthGuard, ChatService, ChatGateway],
})
export class AppModule {}
