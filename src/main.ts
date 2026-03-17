import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api/v1');

  app.enableCors({
    origin: process.env.FRONTEND_URL ?? 'http://localhost:5173',
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(new HttpExceptionFilter());

  const config = new DocumentBuilder()
    .setTitle('EMS API')
    .setDescription('Education Management System — REST API')
    .setVersion('1.0')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      'JWT',
    )
    .addTag(
      'Auth',
      'Authentication — login, refresh, logout, forgot/reset password',
    )
    .addTag('Classes', 'Class (group) management')
    .addTag('Students', 'Student accounts and stats')
    .addTag('Parents', 'Parent accounts, link/unlink children')
    .addTag('Teachers', 'Teacher accounts and stats')
    .addTag('Question Banks', 'Question bank CRUD and sharing')
    .addTag('Questions', 'Question CRUD, bulk actions, analytics')
    .addTag('Tags', 'Question tag management')
    .addTag('Exams', 'Exam lifecycle — create, publish, assign, grade, retry')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: { persistAuthorization: true },
  });

  const port = process.env['PORT'] ?? 3000;
  await app.listen(port);
  console.log(`🚀 Server running on http://localhost:${port}/api/v1`);
  console.log(`📚 Swagger UI: http://localhost:${port}/api/docs`);
}

void bootstrap();
