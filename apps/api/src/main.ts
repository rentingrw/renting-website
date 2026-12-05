import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import express from 'express';

import { AppModule } from './app.module';
import { prisma } from './database/prisma';
import { PrismaExceptionFilter } from './common/prisma-exception.filter';
import { buildCorsOptions } from './cors';
import { ImageUploadService } from './uploads/image-upload.service';
import { RedisIoAdapter } from './realtime/redis-io.adapter';

async function ensureOccupancyColumns() {
  await prisma.$executeRawUnsafe(
    `ALTER TABLE car_listings ADD COLUMN IF NOT EXISTS manual_occupancy_hold BOOLEAN NOT NULL DEFAULT false`,
  );
  await prisma.$executeRawUnsafe(
    `ALTER TABLE driver_profiles ADD COLUMN IF NOT EXISTS manual_occupancy_hold BOOLEAN NOT NULL DEFAULT false`,
  );
}

async function bootstrap() {
  await ensureOccupancyColumns();
  const app = await NestFactory.create(AppModule);

  const redisIoAdapter = new RedisIoAdapter(app);
  try {
    await redisIoAdapter.connectToRedis();
    app.useWebSocketAdapter(redisIoAdapter);
  } catch {
    // Redis unavailable (e.g. NOAUTH, connection refused) — use in-memory adapter (single instance)
    process.stdout.write(
      'Redis not available, using in-memory Socket.io adapter. Add REDIS_URL with password for production.\n',
    );
  }

  app.enableCors(buildCorsOptions());

  const imageUploadService = app.get(ImageUploadService);
  app.use('/dev-media', express.static(imageUploadService.localUploadRoot()));
  if (process.env.NODE_ENV !== 'production' && !process.env.CLOUDINARY_CLOUD_NAME?.trim()) {
    process.stdout.write(
      'Cloudinary not configured — local dev uploads enabled at /dev-media (set CLOUDINARY_* in .env for Cloudinary).\n',
    );
  }

  app.use('/webhooks/clerk', express.raw({ type: 'application/json' }));

  app.useGlobalFilters(new PrismaExceptionFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('renting.rw API')
    .setDescription('renting.rw platform API — car rentals, driver bookings, subscriptions and marketplace management')
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();
  const swaggerDocument = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('/api/docs', app, swaggerDocument);

  await app.listen(process.env.PORT || 3001);
}

bootstrap();
