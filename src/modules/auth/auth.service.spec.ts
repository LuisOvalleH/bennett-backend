import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { AuthService } from './auth.service';
import { createTypedMock } from '../../../test/helpers/type-factory';

jest.mock('argon2', () => ({
  verify: jest.fn(),
  hash: jest.fn(),
}));

describe('AuthService', () => {
  const argon2Verify = jest.mocked(argon2.verify);
  const argon2Hash = jest.mocked(argon2.hash);

  const usersService = createTypedMock<any>({
    findByEmail: jest.fn(),
    findEntityById: jest.fn(),
    updateRefreshTokenHash: jest.fn(),
    markSuccessfulLogin: jest.fn(),
    findOneOrThrow: jest.fn(),
  });
  const jwtService = createTypedMock<any>({
    signAsync: jest.fn(),
    verifyAsync: jest.fn(),
  });
  const configService = createTypedMock<any>({
    get: jest.fn(),
  });
  const auditService = createTypedMock<any>({
    logAction: jest.fn(),
  });

  let service: AuthService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AuthService(usersService, jwtService, configService, auditService);

    configService.get.mockImplementation((key: string, fallback?: string) => {
      const values: Record<string, string> = {
        'auth.accessTokenSecret': 'access-secret',
        'auth.refreshTokenSecret': 'refresh-secret',
        'auth.accessTokenTtl': '15m',
        'auth.refreshTokenTtl': '7d',
      };

      return values[key] ?? fallback;
    });

    jwtService.signAsync
      .mockResolvedValueOnce('access-token')
      .mockResolvedValueOnce('refresh-token');
    argon2Hash.mockResolvedValue('hashed-refresh');
  });

  it('logs in an active user and stores the hashed refresh token', async () => {
    usersService.findByEmail.mockResolvedValue({
      id: 'user-1',
      email: 'teacher@bennett.edu.gt',
      role: 'TEACHER',
      firstName: 'Ana',
      lastName: 'Perez',
      passwordHash: 'stored-hash',
      isActive: true,
      status: 'ACTIVE',
    });
    argon2Verify.mockResolvedValue(true);

    const response = await service.login(
      { email: 'teacher@bennett.edu.gt', password: 'super-secret' },
      '127.0.0.1',
      'jest',
    );

    expect(response.accessToken).toBe('access-token');
    expect(response.refreshToken).toBe('refresh-token');
    expect(usersService.updateRefreshTokenHash).toHaveBeenCalledWith('user-1', 'hashed-refresh');
    expect(usersService.markSuccessfulLogin).toHaveBeenCalledWith('user-1');
    expect(auditService.logAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'AUTH_LOGIN',
        userId: 'user-1',
      }),
    );
  });

  it('rejects login when the password is invalid', async () => {
    usersService.findByEmail.mockResolvedValue({
      id: 'user-1',
      email: 'teacher@bennett.edu.gt',
      role: 'TEACHER',
      firstName: 'Ana',
      lastName: 'Perez',
      passwordHash: 'stored-hash',
      isActive: true,
      status: 'ACTIVE',
    });
    argon2Verify.mockResolvedValue(false);

    await expect(
      service.login({ email: 'teacher@bennett.edu.gt', password: 'wrong' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects refresh when the stored token hash does not match', async () => {
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'user-1',
      email: 'teacher@bennett.edu.gt',
      role: 'TEACHER',
    });
    usersService.findEntityById.mockResolvedValue({
      id: 'user-1',
      email: 'teacher@bennett.edu.gt',
      role: 'TEACHER',
      refreshTokenHash: 'stored-refresh-hash',
      isActive: true,
      firstName: 'Ana',
      lastName: 'Perez',
    });
    argon2Verify.mockResolvedValue(false);

    await expect(service.refreshTokens('refresh-token')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
