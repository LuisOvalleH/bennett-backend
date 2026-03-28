import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getSystemInfo(): { name: string; status: string; docsPath: string } {
    return {
      name: 'Colegio Bennett API',
      status: 'ok',
      docsPath: '/docs',
    };
  }
}

