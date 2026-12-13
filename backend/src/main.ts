import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Resume PDFs arrive as base64 inside JSON, so allow bigger bodies than the 100kb default.
  app.useBodyParser('json', { limit: '15mb' });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
  // Dev setting: allow any origin. Restrict this before going public.
  app.enableCors();
  const port = process.env.PORT || 3000;
  await app.listen(port);
  console.log(`Backend running on http://localhost:${port}`);
}
bootstrap();
