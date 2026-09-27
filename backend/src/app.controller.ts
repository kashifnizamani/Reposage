import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AppService, HealthStatus } from './app.service';

@ApiTags('health')
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  @ApiOperation({ summary: 'API status (same as /health)' })
  getRoot(): Promise<HealthStatus> {
    return this.appService.getHealth();
  }

  @Get('health')
  @ApiOperation({ summary: 'Health check: API + database' })
  getHealth(): Promise<HealthStatus> {
    return this.appService.getHealth();
  }
}
