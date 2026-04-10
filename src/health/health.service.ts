import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class HealthService {
  private readonly startedAt = Date.now();

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  getLiveness() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      version: this.configService.get<string>('app.version', '0.1.0'),
      environment: this.configService.get<string>('app.nodeEnv', 'development'),
    };
  }

  async getReadiness() {
    const startedAt = Date.now();
    const checks = {
      database: false,
    };

    try {
      await this.prisma.$queryRaw(Prisma.sql`SELECT 1`);
      checks.database = true;
    } catch {
      checks.database = false;
    }

    return {
      status: Object.values(checks).every(Boolean) ? 'ready' : 'degraded',
      timestamp: new Date().toISOString(),
      latencyMs: Date.now() - startedAt,
      checks,
    };
  }
}
