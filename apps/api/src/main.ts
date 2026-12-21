import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { BadRequestException, HttpException, HttpStatus } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bodyParser: true });
  const origin = process.env.WEB_ORIGIN ?? 'http://localhost:3000';
  app.enableCors({ origin, credentials: true, methods: ['GET', 'POST', 'PATCH', 'OPTIONS'] });
  const attempts = new Map<string, number[]>();
  // Modest development-mode guardrail. Production needs distributed throttling.
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
    if (process.env.NODE_ENV === 'production') res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');

    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && req.headers.origin && req.headers.origin !== origin) {
      return next(new BadRequestException('Invalid request origin'));
    }
    if (req.method === 'POST' && ['/api/auth/login', '/api/auth/register', '/api/auth/mobile/login', '/api/auth/mobile/register', '/api/auth/google/start', '/api/auth/google/mobile/exchange', '/api/auth/email/start', '/api/auth/email/mobile/start', '/api/auth/email/verify', '/api/auth/email/mobile/verify'].includes(req.path)) {
      const key = `${req.socket.remoteAddress ?? 'unknown'}:${req.path.replace('/mobile/', '/')}`;
      const now = Date.now();
      const recent = (attempts.get(key) ?? []).filter(t => now - t < 5 * 60_000);
      if (recent.length >= 20) return next(new HttpException('Too many requests. Try later.', HttpStatus.TOO_MANY_REQUESTS));
      recent.push(now);
      attempts.set(key, recent);
      if (attempts.size > 10000) attempts.clear();
    }
    next();
  });
  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port, process.env.API_HOST ?? '0.0.0.0');
  console.log(`Uzbekgram API listening on ${port}`);
}
bootstrap().catch(error => { console.error('Startup failed:', error?.message ?? 'Unknown error'); process.exit(1); });
