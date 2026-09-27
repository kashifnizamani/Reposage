import { ApiProperty } from '@nestjs/swagger';
import { IsHexadecimal, IsString, Length } from 'class-validator';

export class ExchangeCodeDto {
  @ApiProperty({ description: 'One-time login code from the OAuth redirect' })
  @IsString()
  @IsHexadecimal()
  @Length(64, 64)
  code: string;
}
