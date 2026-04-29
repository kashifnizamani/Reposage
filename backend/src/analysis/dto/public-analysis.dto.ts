import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsUrl } from 'class-validator';

export class PublicAnalysisDto {
  @ApiProperty({
    description: 'Full GitHub repository URL',
    example: 'https://github.com/OWASP/NodeGoat',
  })
  @IsString()
  @IsNotEmpty()
  @IsUrl({ protocols: ['https'], host_whitelist: ['github.com'] })
  repoUrl: string;
}
