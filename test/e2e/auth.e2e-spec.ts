import { CanActivate, ExecutionContext, INestApplication, ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request = require('supertest');
import { AuthController } from '../../src/modules/auth/auth.controller';
import { AuthService } from '../../src/modules/auth/auth.service';
import { AuthThrottleGuard } from '../../src/modules/auth/auth-throttle.guard';
import { JwtAuthGuard } from '../../src/common/guards/jwt-auth.guard';
import { GlobalExceptionFilter } from '../../src/common/filters/global-exception.filter';

class AllowAllGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    request.user = {
      sub: 'user-1',
      email: 'admin@bennett.edu.gt',
      role: 'ADMIN',
      firstName: 'System',
      lastName: 'Admin',
      status: 'ACTIVE',
    };
    return true;
  }
}

describe('Auth endpoints (e2e)', () => {
  let app: INestApplication;
  const authService = {
    login: jest.fn(),
    refreshTokens: jest.fn(),
    me: jest.fn(),
    logout: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: authService,
        },
      ],
    })
      .overrideGuard(AuthThrottleGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(JwtAuthGuard)
      .useClass(AllowAllGuard)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new GlobalExceptionFilter(app.get(Reflector)));
    await app.init();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects invalid login payloads', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'bad-email', password: '123' })
      .expect(400);

    expect(response.body.message).toEqual(
      expect.arrayContaining([
        expect.stringContaining('email'),
        expect.stringContaining('password'),
      ]),
    );
  });

  it('accepts valid login payloads', async () => {
    authService.login.mockResolvedValue({
      accessToken: 'access',
      refreshToken: 'refresh',
      user: { id: 'user-1', role: 'ADMIN' },
    });

    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'admin@bennett.edu.gt', password: 'ChangeMe123!' })
      .expect(201);

    expect(authService.login).toHaveBeenCalled();
    expect(response.body.accessToken).toBe('access');
  });

  it('rejects invalid refresh token payloads', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .send({ refreshToken: 'not-a-jwt' })
      .expect(400);
  });

  it('returns current user on /auth/me', async () => {
    authService.me.mockResolvedValue({
      id: 'user-1',
      role: 'ADMIN',
      email: 'admin@bennett.edu.gt',
    });

    const response = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', 'Bearer token')
      .expect(200);

    expect(response.body.email).toBe('admin@bennett.edu.gt');
  });

  it('accepts valid refresh payloads', async () => {
    authService.refreshTokens.mockResolvedValue({
      accessToken: 'next-access',
      refreshToken: 'next-refresh',
      user: { id: 'user-1', role: 'ADMIN' },
    });

    const refreshToken =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' +
      'eyJzdWIiOiJ1c2VyLTEiLCJleHAiOjQxMDI0NDQ4MDB9.' +
      'signature';

    const response = await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .send({ refreshToken })
      .expect(201);

    expect(authService.refreshTokens).toHaveBeenCalledWith(refreshToken, expect.anything(), undefined);
    expect(response.body.accessToken).toBe('next-access');
  });

  it('logs out the current user', async () => {
    authService.logout.mockResolvedValue({ success: true });

    const response = await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('Authorization', 'Bearer token')
      .expect(201);

    expect(authService.logout).toHaveBeenCalledWith('user-1', expect.anything(), undefined);
    expect(response.body).toEqual({ success: true });
  });
});
