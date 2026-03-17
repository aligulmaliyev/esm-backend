import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Request } from 'express';
import { StorageService } from '../common/services/storage.service';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RefreshDto } from './dto/refresh.dto';
import { LogoutDto } from './dto/logout.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  AllowPendingPasswordChange,
  Public,
} from '../common/decorators/public.decorator';
import { User } from '../users/user.entity';
import type { AuthenticatedUser } from './strategies/jwt.strategy';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private authService: AuthService,
    @InjectRepository(User) private userRepo: Repository<User>,
    private storage: StorageService,
  ) {}

  @Public()
  @Post('login')
  @ApiOperation({ summary: 'Login with email + password' })
  @ApiBody({ type: LoginDto })
  @ApiResponse({
    status: 200,
    description: 'Login successful, returns tokens and user',
  })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.authService.login(dto.email, dto.password, req);
  }

  @Get('me')
  @AllowPendingPasswordChange()
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Get current authenticated user' })
  @ApiResponse({ status: 200, description: 'Returns the current user profile' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  getMe(@CurrentUser() user: User) {
    return this.authService.getMe(user.id);
  }

  @Public()
  @Post('refresh')
  @ApiOperation({ summary: 'Refresh access token using refresh token' })
  @ApiBody({ type: RefreshDto })
  @ApiResponse({ status: 200, description: 'Returns new access token' })
  @ApiResponse({ status: 401, description: 'Invalid or expired refresh token' })
  refresh(@Body() dto: RefreshDto) {
    return this.authService.refresh(dto.refreshToken);
  }

  @Post('logout')
  @AllowPendingPasswordChange()
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Logout from current device' })
  @ApiBody({ type: LogoutDto })
  @ApiResponse({ status: 200, description: 'Logged out successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  logout(@Body() dto: LogoutDto, @CurrentUser() user: User) {
    return this.authService.logout(dto.refreshToken, user.id);
  }

  @Post('logout-all')
  @AllowPendingPasswordChange()
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Logout from all devices' })
  @ApiResponse({ status: 200, description: 'Logged out from all devices' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  logoutAll(@CurrentUser() user: User) {
    return this.authService.logoutAll(user.id);
  }

  @Patch('profile')
  @ApiBearerAuth('JWT')
  @ApiOperation({
    summary: 'Update current user profile (name, phone, avatarUrl)',
  })
  @ApiBody({ type: UpdateProfileDto })
  @ApiResponse({ status: 200, description: 'Profile updated' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  updateProfile(@CurrentUser() user: User, @Body() dto: UpdateProfileDto) {
    return this.authService.updateProfile(user.id, dto);
  }

  @Patch('change-password')
  @AllowPendingPasswordChange()
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Change current user password' })
  @ApiBody({ type: ChangePasswordDto })
  @ApiResponse({ status: 200, description: 'Password changed successfully' })
  @ApiResponse({ status: 400, description: 'Current password is wrong' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  changePassword(@CurrentUser() user: User, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(
      user.id,
      dto.currentPassword,
      dto.newPassword,
    );
  }

  @Get('settings')
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Get current user settings' })
  @ApiResponse({ status: 200, description: 'User settings' })
  getSettings(@CurrentUser() user: User) {
    return this.authService.getSettings(user.id);
  }

  @Put('settings')
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Update current user settings' })
  @ApiResponse({ status: 200, description: 'Settings updated' })
  updateSettings(
    @CurrentUser() user: User,
    @Body() body: Record<string, unknown>,
  ) {
    return this.authService.updateSettings(user.id, body);
  }

  @Get('sessions')
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Get active sessions for current user' })
  @ApiResponse({ status: 200, description: 'List of active sessions' })
  getSessions(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getSessions(user.id, user.currentSessionId);
  }

  @Delete('sessions/:id')
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Terminate a specific session' })
  @ApiResponse({ status: 200, description: 'Session terminated' })
  terminateSession(@CurrentUser() user: User, @Param('id') id: string) {
    return this.authService.terminateSession(user.id, id);
  }

  @Post('sessions/terminate-all')
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Terminate all other sessions' })
  @ApiResponse({ status: 200, description: 'All other sessions terminated' })
  terminateAllSessions(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.terminateAllSessions(
      user.id,
      user.currentSessionId,
    );
  }

  @Post('sessions/cleanup-duplicates')
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'One-time: revoke duplicate sessions per device' })
  @ApiResponse({ status: 200, description: 'Duplicate sessions cleaned up' })
  cleanupDuplicateSessions() {
    return this.authService.cleanupDuplicateSessions();
  }

  @Patch('profile/avatar')
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Upload/replace profile avatar' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage() }))
  async uploadProfileAvatar(
    @CurrentUser() user: User,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    if (!file) throw new BadRequestException('Fayl tələb olunur');
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.mimetype))
      throw new BadRequestException('Yalnız JPEG, PNG və WebP icazəlidir');
    if (file.size > 5 * 1024 * 1024)
      throw new BadRequestException('Fayl 5MB limitini keçir');

    const existing = await this.userRepo.findOne({ where: { id: user.id } });
    if (existing?.avatarKey) {
      await this.storage.delete(existing.avatarKey);
    }

    const result = await this.storage.uploadAvatar(
      file.buffer,
      file.originalname,
      file.mimetype,
    );

    await this.userRepo.update(user.id, {
      avatarUrl: result.url,
      avatarKey: result.key,
    });

    return { data: { avatarUrl: result.url } };
  }

  @Delete('profile/avatar')
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Remove profile avatar' })
  async removeProfileAvatar(@CurrentUser() user: User) {
    const existing = await this.userRepo.findOne({ where: { id: user.id } });
    if (existing?.avatarKey) {
      await this.storage.delete(existing.avatarKey);
    }
    await this.userRepo.update(user.id, {
      avatarUrl: null as unknown as string,
      avatarKey: null as unknown as string,
    });
    return { data: { avatarUrl: null } };
  }

  @Post('avatar')
  @ApiBearerAuth('JWT')
  @ApiOperation({
    summary: 'Upload avatar image (legacy — use PATCH /auth/profile/avatar)',
  })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage() }))
  async uploadAvatar(
    @CurrentUser() user: User,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    if (!file) throw new BadRequestException('Fayl tələb olunur');
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.mimetype))
      throw new BadRequestException('Yalnız JPEG, PNG və WebP icazəlidir');
    if (file.size > 5 * 1024 * 1024)
      throw new BadRequestException('Fayl 5MB limitini keçir');

    const existing = await this.userRepo.findOne({ where: { id: user.id } });
    if (existing?.avatarKey) {
      await this.storage.delete(existing.avatarKey);
    }

    const result = await this.storage.uploadAvatar(
      file.buffer,
      file.originalname,
      file.mimetype,
    );

    await this.userRepo.update(user.id, {
      avatarUrl: result.url,
      avatarKey: result.key,
    });

    return { data: { avatarUrl: result.url } };
  }

  @Public()
  @Post('forgot-password')
  @ApiOperation({ summary: 'Request password reset code' })
  @ApiBody({ type: ForgotPasswordDto })
  @ApiResponse({ status: 200, description: 'Reset code sent to email' })
  @ApiResponse({ status: 404, description: 'Email not found' })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto.email);
  }

  @Public()
  @Post('reset-password')
  @ApiOperation({ summary: 'Reset password with code' })
  @ApiBody({ type: ResetPasswordDto })
  @ApiResponse({ status: 200, description: 'Password reset successfully' })
  @ApiResponse({ status: 400, description: 'Invalid or expired token' })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto.token, dto.password);
  }
}
