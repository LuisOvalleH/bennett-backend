import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import type { StringValue } from 'ms';
import { JwtUser } from '../../common/interfaces/jwt-user.interface';
import { AuditService } from '../audit/audit.service';
import { UsersService } from '../users/users.service';
import { AuthResponseDto } from './dto/auth-response.dto';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
  ) {}

  async login(input: LoginDto, ipAddress?: string, userAgent?: string): Promise<AuthResponseDto> {
    const user = await this.usersService.findByEmail(input.email);

    if (!user || !user.isActive || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Invalid credentials.');
    }

    const passwordMatches = await argon2.verify(user.passwordHash, input.password);

    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid credentials.');
    }

    const tokens = await this.generateTokens({
      sub: user.id,
      email: user.email,
      role: user.role as JwtUser['role'],
    });

    await this.usersService.updateRefreshTokenHash(user.id, await argon2.hash(tokens.refreshToken));
    await this.usersService.markSuccessfulLogin(user.id);
    await this.auditService.logAction({
      userId: user.id,
      action: 'AUTH_LOGIN',
      entity: 'Auth',
      entityId: user.id,
      ipAddress,
      userAgent,
    });

    return {
      ...tokens,
      accessTokenExpiresIn: this.configService.get<string>('auth.accessTokenTtl', '15m'),
      refreshTokenExpiresIn: this.configService.get<string>('auth.refreshTokenTtl', '7d'),
      user: {
        id: user.id,
        email: user.email,
        role: user.role as AuthResponseDto['user']['role'],
        firstName: user.firstName,
        lastName: user.lastName,
      },
    };
  }

  async refreshTokens(refreshToken: string, ipAddress?: string, userAgent?: string): Promise<AuthResponseDto> {
    let payload: JwtUser;

    try {
      payload = await this.jwtService.verifyAsync<JwtUser>(refreshToken, {
        secret: this.configService.get<string>('auth.refreshTokenSecret', ''),
      });
    } catch {
      throw new UnauthorizedException('Invalid refresh token.');
    }

    const user = await this.usersService.findEntityById(payload.sub);

    if (!user || !user.refreshTokenHash || !user.isActive) {
      throw new UnauthorizedException('Refresh token is not valid anymore.');
    }

    const refreshMatches = await argon2.verify(user.refreshTokenHash, refreshToken);

    if (!refreshMatches) {
      throw new ForbiddenException('Refresh token mismatch.');
    }

    const tokens = await this.generateTokens({
      sub: user.id,
      email: user.email,
      role: user.role as JwtUser['role'],
    });

    await this.usersService.updateRefreshTokenHash(user.id, await argon2.hash(tokens.refreshToken));
    await this.auditService.logAction({
      userId: user.id,
      action: 'AUTH_REFRESH',
      entity: 'Auth',
      entityId: user.id,
      ipAddress,
      userAgent,
    });

    return {
      ...tokens,
      accessTokenExpiresIn: this.configService.get<string>('auth.accessTokenTtl', '15m'),
      refreshTokenExpiresIn: this.configService.get<string>('auth.refreshTokenTtl', '7d'),
      user: {
        id: user.id,
        email: user.email,
        role: user.role as AuthResponseDto['user']['role'],
        firstName: user.firstName,
        lastName: user.lastName,
      },
    };
  }

  async logout(userId: string, ipAddress?: string, userAgent?: string): Promise<{ success: boolean }> {
    await this.usersService.updateRefreshTokenHash(userId, null);
    await this.auditService.logAction({
      userId,
      action: 'AUTH_LOGOUT',
      entity: 'Auth',
      entityId: userId,
      ipAddress,
      userAgent,
    });
    return { success: true };
  }

  async me(userId: string) {
    return this.usersService.findOneOrThrow(userId);
  }

  private async generateTokens(payload: JwtUser): Promise<Pick<AuthResponseDto, 'accessToken' | 'refreshToken'>> {
    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: this.configService.get<string>('auth.accessTokenSecret', ''),
        expiresIn: this.configService.get<string>('auth.accessTokenTtl', '15m') as StringValue,
      }),
      this.jwtService.signAsync(payload, {
        secret: this.configService.get<string>('auth.refreshTokenSecret', ''),
        expiresIn: this.configService.get<string>('auth.refreshTokenTtl', '7d') as StringValue,
      }),
    ]);

    return {
      accessToken,
      refreshToken,
    };
  }
}
