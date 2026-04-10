import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request = require('supertest');
import { ConfigService } from '@nestjs/config';
import { AppController } from '../../src/app.controller';
import { AppService } from '../../src/app.service';
import { GlobalExceptionFilter } from '../../src/common/filters/global-exception.filter';
import { HealthController } from '../../src/health/health.controller';
import { HealthService } from '../../src/health/health.service';

describe('System endpoints (e2e)', () => {
  let app: INestApplication;
  const healthService = {
    getLiveness: jest.fn(() => ({
      status: 'ok',
      timestamp: '2026-01-01T00:00:00.000Z',
      uptimeSeconds: 10,
      version: '0.1.0-test',
      environment: 'test',
    })),
    getReadiness: jest.fn(async () => ({
      status: 'ready',
      timestamp: '2026-01-01T00:00:00.000Z',
      latencyMs: 4,
      checks: { database: true },
    })),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AppController, HealthController],
      providers: [
        AppService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, fallback?: unknown) => {
              const values: Record<string, unknown> = {
                'app.nodeEnv': 'test',
                'app.swaggerEnabled': true,
                'app.swaggerPath': 'docs',
                'app.version': '0.1.0-test',
              };

              return values[key] ?? fallback;
            }),
          },
        },
        {
          provide: HealthService,
          useValue: healthService,
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    const reflector = app.get('Reflector');
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new GlobalExceptionFilter(reflector));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    healthService.getLiveness.mockClear();
    healthService.getReadiness.mockClear();
    healthService.getReadiness.mockResolvedValue({
      status: 'ready',
      timestamp: '2026-01-01T00:00:00.000Z',
      latencyMs: 4,
      checks: { database: true },
    });
  });

  it('returns public system info on /api', async () => {
    const response = await request(app.getHttpServer()).get('/api').expect(200);

    expect(response.body).toEqual({
      name: 'Colegio Bennett API v0.1.0-test',
      status: 'ok',
      docsPath: '/docs',
    });
  });

  it('returns liveness on /api/health', async () => {
    const response = await request(app.getHttpServer()).get('/api/health').expect(200);

    expect(response.body.status).toBe('ok');
    expect(response.body.version).toBe('0.1.0-test');
  });

  it('returns readiness on /api/ready', async () => {
    const response = await request(app.getHttpServer()).get('/api/ready').expect(200);

    expect(response.body.status).toBe('ready');
    expect(response.body.checks.database).toBe(true);
    expect(response.body.latencyMs).toBe(4);
  });

  it('returns 503 when readiness is degraded', async () => {
    healthService.getReadiness.mockResolvedValueOnce({
      status: 'degraded',
      timestamp: '2026-01-01T00:00:00.000Z',
      latencyMs: 18,
      checks: { database: false },
    });

    const response = await request(app.getHttpServer()).get('/api/ready').expect(503);

    expect(response.body.status).toBe('degraded');
    expect(response.body.checks.database).toBe(false);
  });
});
