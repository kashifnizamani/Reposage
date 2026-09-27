import {
  Controller,
  ForbiddenException,
  Get,
  Param,
  Request,
  UseGuards,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { UserResponseDto } from './dto/user-response.dto';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  /**
   * Previously returned EVERY user (including GitHub tokens) without auth.
   * Now returns only the logged-in user, wrapped in an array so existing
   * frontend code that calls GET /users keeps working.
   */
  @Get()
  @ApiOperation({ summary: 'Get the current user (as a single-item list)' })
  @ApiResponse({ type: [UserResponseDto] })
  async getCurrentUserList(@Request() req: any): Promise<UserResponseDto[]> {
    const me = await this.usersService.getUserById(req.user.id);
    return [me];
  }

  @Get('me')
  @ApiOperation({ summary: 'Get the current user' })
  @ApiResponse({ type: UserResponseDto })
  async getMe(@Request() req: any): Promise<UserResponseDto> {
    return this.usersService.getUserById(req.user.id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get user by ID (only your own)' })
  @ApiResponse({ type: UserResponseDto })
  async getUserById(
    @Param('id') id: string,
    @Request() req: any,
  ): Promise<UserResponseDto> {
    if (id !== req.user.id) {
      throw new ForbiddenException('You can only view your own profile');
    }
    return this.usersService.getUserById(id);
  }
}
