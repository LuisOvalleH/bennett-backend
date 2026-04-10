import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AppService {
  constructor(private readonly configService: ConfigService) {}

  getSystemInfo(): { name: string; status: string; docsPath: string | null } {
    const swaggerEnabled = this.configService.get<boolean>(
      'app.swaggerEnabled',
      this.configService.get<string>('app.nodeEnv', 'development') !== 'production',
    );
    const swaggerPath = this.configService.get<string>('app.swaggerPath', 'docs');
    const version = this.configService.get<string>('app.version', '0.1.0');

    return {
      name: `Colegio Bennett API v${version}`,
      status: 'ok',
      docsPath: swaggerEnabled ? `/${swaggerPath}` : null,
    };
  }
}
