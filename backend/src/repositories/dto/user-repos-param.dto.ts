import { IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UserReposParamDto {
  @ApiProperty({
    example: 'b5b302a1-0c2b-45c3-9c25-a16bc8ee8380',
    description: 'User UUID',
  })
  @IsUUID()
  userId: string;
}
