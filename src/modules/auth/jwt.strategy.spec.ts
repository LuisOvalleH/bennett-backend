import { UnauthorizedException } from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy', () => {
  const configService = {
    get: jest.fn().mockReturnValue('access-secret'),
  };
  const usersService = {
    findEntityById: jest.fn(),
  };

  let strategy: JwtStrategy;

  beforeEach(() => {
    jest.clearAllMocks();
    strategy = new JwtStrategy(configService as any, usersService as any);
  });

  it('returns the payload for active users', async () => {
    usersService.findEntityById.mockResolvedValue({
      id: 'user-1',
      isActive: true,
      status: 'ACTIVE',
    });

    await expect(
      strategy.validate({ sub: 'user-1', email: 'admin@bennett.edu.gt', role: 'ADMIN' } as any),
    ).resolves.toEqual({
      sub: 'user-1',
      email: 'admin@bennett.edu.gt',
      role: 'ADMIN',
    });
  });

  it('rejects deactivated users even if the JWT is valid', async () => {
    usersService.findEntityById.mockResolvedValue({
      id: 'user-1',
      isActive: false,
      status: 'INACTIVE',
    });

    await expect(
      strategy.validate({ sub: 'user-1', email: 'admin@bennett.edu.gt', role: 'ADMIN' } as any),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
