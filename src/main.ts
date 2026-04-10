import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory, Reflector } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
  });

  const configService = app.get(ConfigService);
  const reflector = app.get(Reflector);
  const nodeEnv = configService.get<string>('app.nodeEnv', 'development');
  const apiPrefix = configService.get<string>('app.apiPrefix', 'api');
  const frontendOrigins = configService.get<string[]>('app.frontendOrigins', []);
  const swaggerPath = configService.get<string>('app.swaggerPath', 'docs');
  const swaggerEnabled = configService.get<boolean>('app.swaggerEnabled', nodeEnv !== 'production');
  const port = configService.get<number>('app.port', 3000);

  app.setGlobalPrefix(apiPrefix);
  app.enableShutdownHooks();
  if (nodeEnv === 'production') {
    app.getHttpAdapter().getInstance().set('trust proxy', 1);
  }
  app.getHttpAdapter().getInstance().disable('x-powered-by');
  app.getHttpAdapter().getInstance().use((request: Request, response: Response, next: NextFunction) => {
    const startedAt = Date.now();
    const requestId = request.headers['x-request-id']?.toString() || randomUUID();
    request.headers['x-request-id'] = requestId;
    response.setHeader('x-request-id', requestId);

    response.on('finish', () => {
      if (request.path === `/${apiPrefix}/health` || request.path === `/${apiPrefix}/ready`) {
        return;
      }

      const durationMs = Date.now() - startedAt;
      const actor =
        typeof request.user === 'object' &&
        request.user !== null &&
        'sub' in request.user &&
        typeof request.user.sub === 'string'
          ? request.user.sub
          : 'anonymous';
      console.log(
        JSON.stringify({
          level: 'info',
          type: 'http_request',
          requestId,
          method: request.method,
          path: request.originalUrl,
          statusCode: response.statusCode,
          durationMs,
          actor,
        }),
      );
    });

    next();
  });
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (error: Error | null, allow?: boolean) => void,
    ) => {
      if (!origin) {
        callback(null, true);
        return;
      }

      if (frontendOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error(`Origin ${origin} is not allowed by CORS.`), false);
    },
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
    maxAge: 86400,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );
  app.useGlobalFilters(new GlobalExceptionFilter(reflector));

  if (swaggerEnabled) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Colegio Bennett API')
      .setDescription('Professional school management API built with NestJS, Prisma and Supabase Postgres.')
      .setVersion('1.0.0')
      .addBearerAuth(
        {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          in: 'header',
        },
        'access-token',
      )
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup(swaggerPath, app, document, {
      swaggerOptions: {
        persistAuthorization: nodeEnv !== 'production',
      },
    });
  }

  await app.listen(port);
}

void bootstrap();
