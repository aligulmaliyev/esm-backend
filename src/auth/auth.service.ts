import * as crypto from 'crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Request } from 'express';
import { Repository } from 'typeorm';
import { Organization } from '../organizations/organization.entity';
import { User } from '../users/user.entity';
import { RefreshToken } from './entities/refresh-token.entity';
import { parseDevice, getClientIp } from '../common/utils/device-parser';
import type {
  AuthResponse,
  JwtPayload,
  OrganizationResponse,
  UserResponse,
} from '../shared/types/auth.types';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private userRepo: Repository<User>,
    @InjectRepository(Organization) private orgRepo: Repository<Organization>,
    @InjectRepository(RefreshToken)
    private refreshRepo: Repository<RefreshToken>,
    private jwtService: JwtService,
    private configService: ConfigService,
  ) {}

  // ── Validate credentials ──────────────────────────────────────────────────
  async validateUser(email: string, password: string): Promise<User> {
    const user = await this.userRepo.findOne({ where: { email } });
    if (!user) throw new UnauthorizedException('Email və ya şifrə yanlışdır');
    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) throw new UnauthorizedException('Email və ya şifrə yanlışdır');
    if (!user.isActive) throw new UnauthorizedException('Hesab deaktivdir');
    return user;
  }

  // ── Login ─────────────────────────────────────────────────────────────────
  async login(
    email: string,
    password: string,
    request: Request,
  ): Promise<AuthResponse> {
    const user = await this.validateUser(email, password);

    const userAgent = request.headers['user-agent'] ?? '';
    const parsed = parseDevice(userAgent);
    const ipAddress = getClientIp(request);

    // ── Upsert: same browser+OS → reuse existing session ─────────────────────
    const session = await this.upsertSession(user.id, {
      ...parsed,
      ipAddress,
      userAgent,
    });
    const accessToken = this.generateAccessToken(user, session.id);

    let organization: OrganizationResponse | undefined;
    if (user.organizationId) {
      const org = await this.orgRepo.findOne({
        where: { id: user.organizationId },
      });
      if (org) organization = this.toOrgResponse(org);
    }

    await this.userRepo.update(user.id, { lastLoginAt: new Date() });

    return {
      user: this.toUserResponse(user),
      accessToken,
      refreshToken: session.token,
      organization,
    };
  }

  // ── Refresh tokens ────────────────────────────────────────────────────────
  async refresh(
    refreshTokenStr: string,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const tokenRecord = await this.refreshRepo.findOne({
      where: { token: refreshTokenStr, isRevoked: false },
      relations: ['user'],
    });

    if (!tokenRecord) {
      throw new UnauthorizedException('Refresh token etibarsızdır');
    }

    if (new Date() > tokenRecord.expiresAt) {
      await this.refreshRepo.update(tokenRecord.id, { isRevoked: true });
      throw new UnauthorizedException(
        'Refresh token vaxtı bitib. Yenidən daxil olun',
      );
    }

    if (!tokenRecord.user.isActive) {
      throw new UnauthorizedException('Hesab deaktivdir');
    }

    // Rotate token value in-place (same row id → same sessionId in JWT)
    const newTokenValue = crypto.randomBytes(64).toString('hex');
    const refreshExpiresIn =
      this.configService.get<string>('JWT_REFRESH_EXPIRES_IN') ?? '7d';
    const days = parseInt(refreshExpiresIn, 10) || 7;
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

    await this.refreshRepo.update(tokenRecord.id, {
      token: newTokenValue,
      expiresAt,
      lastActive: new Date(),
    });

    const newAccessToken = this.generateAccessToken(
      tokenRecord.user,
      tokenRecord.id, // same session id — no new row created
    );

    return { accessToken: newAccessToken, refreshToken: newTokenValue };
  }

  // ── Logout ────────────────────────────────────────────────────────────────
  async logout(
    refreshTokenStr: string | undefined,
    userId: string,
  ): Promise<{ message: string }> {
    if (refreshTokenStr) {
      await this.refreshRepo.update(
        { token: refreshTokenStr, userId },
        { isRevoked: true },
      );
    }
    return { message: 'Çıxış edildi' };
  }

  // ── Logout all devices ────────────────────────────────────────────────────
  async logoutAll(userId: string): Promise<{ message: string }> {
    await this.refreshRepo.update(
      { userId, isRevoked: false },
      { isRevoked: true },
    );
    return { message: 'Bütün cihazlardan çıxış edildi' };
  }

  // ── Forgot password ───────────────────────────────────────────────────────
  async forgotPassword(email: string): Promise<{ message: string }> {
    const user = await this.userRepo.findOne({ where: { email } });

    const safeMessage =
      'Əgər bu email qeydiyyatda varsa, şifrə sıfırlama kodu göndərildi';

    if (!user) return { message: safeMessage };

    const resetCode = Math.floor(100000 + Math.random() * 900000).toString();
    const resetExpiry = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes

    await this.userRepo.update(user.id, {
      resetPasswordCode: resetCode,
      resetPasswordExpiry: resetExpiry,
    });

    // TODO: Send email — for now log to console
    console.log(`\n📧 Password reset code for ${email}: ${resetCode}\n`);

    return { message: safeMessage };
  }

  // ── Reset password ────────────────────────────────────────────────────────
  async resetPassword(
    code: string,
    newPassword: string,
  ): Promise<{ message: string }> {
    const user = await this.userRepo.findOne({
      where: { resetPasswordCode: code },
    });

    if (!user) throw new BadRequestException('Sıfırlama kodu etibarsızdır');

    if (!user.resetPasswordExpiry || new Date() > user.resetPasswordExpiry) {
      throw new BadRequestException('Sıfırlama kodunun vaxtı bitib');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);

    await this.userRepo.update(user.id, {
      passwordHash,
      resetPasswordCode: null,
      resetPasswordExpiry: null,
      mustChangePassword: false,
    });

    // Revoke all refresh tokens for security
    await this.refreshRepo.update(
      { userId: user.id, isRevoked: false },
      { isRevoked: true },
    );

    return { message: 'Şifrə uğurla dəyişdirildi. Yenidən daxil olun.' };
  }

  // ── Get me ────────────────────────────────────────────────────────────────
  async getMe(userId: string): Promise<{
    data: { user: UserResponse; organization: OrganizationResponse | null };
  }> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();
    if (!user.isActive) throw new UnauthorizedException('Hesab deaktivdir');

    let organization: OrganizationResponse | null = null;
    if (user.organizationId) {
      const org = await this.orgRepo.findOne({
        where: { id: user.organizationId },
      });
      if (org) organization = this.toOrgResponse(org);
    }

    return {
      data: {
        user: this.toUserResponse(user),
        organization,
      },
    };
  }

  // ── Update profile ────────────────────────────────────────────────────────
  async updateProfile(
    userId: string,
    dto: {
      firstName?: string;
      lastName?: string;
      phone?: string;
      avatarUrl?: string;
      bio?: string;
      subjects?: string[];
      experienceYears?: number;
      courseName?: string;
      courseDescription?: string;
      address?: string;
    },
  ): Promise<{ data: UserResponse }> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('İstifadəçi tapılmadı');

    const userUpdates: Partial<User> = {};
    if (dto.firstName !== undefined) userUpdates.firstName = dto.firstName;
    if (dto.lastName !== undefined) userUpdates.lastName = dto.lastName;
    if (dto.phone !== undefined) userUpdates.phone = dto.phone;
    if (dto.bio !== undefined) userUpdates.bio = dto.bio;
    if (dto.subjects !== undefined) userUpdates.subjects = dto.subjects;
    if (dto.experienceYears !== undefined)
      userUpdates.experienceYears = dto.experienceYears;

    if (Object.keys(userUpdates).length > 0) {
      await this.userRepo.update(userId, userUpdates);
    }

    // Course fields update the organization, not the user
    if (
      user.organizationId &&
      (dto.courseName !== undefined ||
        dto.courseDescription !== undefined ||
        dto.address !== undefined)
    ) {
      const orgUpdates: Partial<{
        name: string;
        description: string;
        address: string;
      }> = {};
      if (dto.courseName !== undefined) orgUpdates.name = dto.courseName;
      if (dto.courseDescription !== undefined)
        orgUpdates.description = dto.courseDescription;
      if (dto.address !== undefined) orgUpdates.address = dto.address;
      await this.orgRepo.update(user.organizationId, orgUpdates);
    }

    const updated = await this.userRepo.findOne({ where: { id: userId } });
    if (!updated) throw new NotFoundException('İstifadəçi tapılmadı');
    return { data: this.toUserResponse(updated) };
  }

  // ── Change password ───────────────────────────────────────────────────────
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<{ message: string }> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('İstifadəçi tapılmadı');

    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) throw new BadRequestException('Mövcud şifrə yanlışdır');

    const hash = await bcrypt.hash(newPassword, 10);
    await this.userRepo.update(userId, {
      passwordHash: hash,
      mustChangePassword: false,
    });

    // Revoke all refresh tokens for security after password change
    await this.refreshRepo.update(
      { userId, isRevoked: false },
      { isRevoked: true },
    );

    return { message: 'Şifrə uğurla dəyişdirildi' };
  }

  // ── Get/Update user settings ──────────────────────────────────────────────
  async getSettings(userId: string): Promise<Record<string, unknown>> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('İstifadəçi tapılmadı');
    return (user.settings ?? {}) as Record<string, unknown>;
  }

  async updateSettings(
    userId: string,
    settings: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('İstifadəçi tapılmadı');

    const merged = {
      ...(user.settings ?? {}),
      ...settings,
    } as typeof user.settings;
    await this.userRepo.update(userId, { settings: merged });
    return merged as Record<string, unknown>;
  }

  // ── Sessions ──────────────────────────────────────────────────────────────
  async getSessions(
    userId: string,
    currentSessionId?: string,
  ): Promise<{ data: object[] }> {
    const tokens = await this.refreshRepo.find({
      where: { userId, isRevoked: false },
      order: { createdAt: 'DESC' },
    });

    const now = new Date();
    const sessions = tokens
      .filter((t) => t.expiresAt > now)
      .map((t) => ({
        id: t.id,
        deviceName: t.deviceName ?? t.deviceInfo ?? 'Web Browser',
        deviceType: t.deviceType ?? 'desktop',
        browserName: t.browserName ?? null,
        osName: t.osName ?? null,
        osVersion: t.osVersion ?? null,
        ipAddress: t.ipAddress ?? '—',
        lastActive: (t.lastActive ?? t.createdAt).toISOString(),
        isCurrent: currentSessionId ? t.id === currentSessionId : false,
      }));

    return { data: sessions };
  }

  async terminateSession(
    userId: string,
    sessionId: string,
  ): Promise<{ message: string }> {
    await this.refreshRepo.update(
      { id: sessionId, userId },
      { isRevoked: true },
    );
    return { message: 'Sessiya sonlandırıldı' };
  }

  async terminateAllSessions(
    userId: string,
    currentSessionId?: string,
  ): Promise<{ message: string }> {
    // Keep the current session, revoke all others
    const tokens = await this.refreshRepo.find({
      where: { userId, isRevoked: false },
      order: { createdAt: 'DESC' },
    });

    const idsToRevoke = tokens
      .filter((t) => t.id !== currentSessionId)
      .map((t) => t.id);

    if (idsToRevoke.length > 0) {
      await this.refreshRepo
        .createQueryBuilder()
        .update()
        .set({ isRevoked: true })
        .whereInIds(idsToRevoke)
        .execute();
    }

    return { message: 'Bütün digər sessionlar sonlandırıldı' };
  }

  // ── Cleanup expired tokens ────────────────────────────────────────────────
  async cleanupExpiredTokens(): Promise<void> {
    const result = await this.refreshRepo
      .createQueryBuilder()
      .delete()
      .where('expires_at < :now', { now: new Date() })
      .orWhere('is_revoked = true')
      .execute();
    console.log(`🗑️ ${result.affected ?? 0} expired/revoked tokens cleaned up`);
  }

  // ── Helpers ───────────────────────────────────────────────────────────────
  private generateAccessToken(user: User, sessionId?: string): string {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      sessionId,
    };
    // expiresIn is already set in JwtModule.registerAsync signOptions (from JWT_EXPIRES_IN env)
    return this.jwtService.sign(payload);
  }

  // ── Upsert session (same device → reuse row) ──────────────────────────────
  private async upsertSession(
    userId: string,
    device: {
      deviceName: string;
      browserName: string;
      browserVersion: string;
      osName: string;
      osVersion: string;
      deviceType: string;
      ipAddress: string;
      userAgent: string;
    },
  ): Promise<RefreshToken> {
    const token = crypto.randomBytes(64).toString('hex');
    const refreshExpiresIn =
      this.configService.get<string>('JWT_REFRESH_EXPIRES_IN') ?? '7d';
    const days = parseInt(refreshExpiresIn, 10) || 7;
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

    // Match by user + browser + OS (device fingerprint)
    const existing = await this.refreshRepo.findOne({
      where: {
        userId,
        browserName: device.browserName,
        osName: device.osName,
        isRevoked: false,
      },
    });

    if (existing) {
      // Update in-place: rotate token, extend expiry, refresh device details
      await this.refreshRepo.update(existing.id, {
        token,
        expiresAt,
        lastActive: new Date(),
        ipAddress: device.ipAddress,
        userAgent: device.userAgent,
        browserVersion: device.browserVersion,
        osVersion: device.osVersion,
        deviceName: device.deviceName,
        deviceType: device.deviceType,
      });
      return { ...existing, token, expiresAt, lastActive: new Date() };
    }

    // Create new session for this device
    const refreshToken = this.refreshRepo.create({
      token,
      userId,
      expiresAt,
      deviceName: device.deviceName,
      browserName: device.browserName,
      browserVersion: device.browserVersion,
      osName: device.osName,
      osVersion: device.osVersion,
      deviceType: device.deviceType,
      ipAddress: device.ipAddress,
      userAgent: device.userAgent,
      lastActive: new Date(),
    });

    return this.refreshRepo.save(refreshToken);
  }

  // ── One-time duplicate cleanup ────────────────────────────────────────────
  async cleanupDuplicateSessions(): Promise<{ cleaned: number }> {
    // Find userId+browser+OS combos with more than 1 active session
    const duplicates = await this.refreshRepo
      .createQueryBuilder('s')
      .select('s.userId', 'userId')
      .addSelect('s.browserName', 'browserName')
      .addSelect('s.osName', 'osName')
      .addSelect('MAX(s.lastActive)', 'maxActive')
      .where('s.isRevoked = false')
      .groupBy('s.userId')
      .addGroupBy('s.browserName')
      .addGroupBy('s.osName')
      .having('COUNT(*) > 1')
      .getRawMany<{
        userId: string;
        browserName: string | null;
        osName: string | null;
        maxActive: string;
      }>();

    let cleaned = 0;
    for (const dup of duplicates) {
      const result = await this.refreshRepo
        .createQueryBuilder()
        .update()
        .set({ isRevoked: true })
        .where('user_id = :userId', { userId: dup.userId })
        .andWhere(
          dup.browserName ? 'browser_name = :browser' : 'browser_name IS NULL',
          { browser: dup.browserName },
        )
        .andWhere(dup.osName ? 'os_name = :os' : 'os_name IS NULL', {
          os: dup.osName,
        })
        .andWhere('is_revoked = false')
        .andWhere('last_active < :maxActive', { maxActive: dup.maxActive })
        .execute();
      cleaned += result.affected ?? 0;
    }

    console.log(`🧹 ${cleaned} duplicate session(s) cleaned up`);
    return { cleaned };
  }

  toUserResponse(user: User): UserResponse {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      role: user.role,
      isActive: user.isActive,
      isIndependent: user.isIndependent,
      organizationId: user.organizationId,
      avatarUrl: user.avatarUrl ?? null,
      enabledModules: user.enabledModules,
      bio: user.bio,
      subjects: user.subjects,
      experienceYears: user.experienceYears,
      mustChangePassword: user.mustChangePassword,
      createdAt: user.createdAt,
    };
  }

  toOrgResponse(org: Organization): OrganizationResponse {
    return {
      id: org.id,
      name: org.name,
      logoUrl: org.settings?.branding?.logoUrl ?? null,
      enabledModules: org.enabledModules,
      teacherRestrictions: org.teacherRestrictions,
    };
  }
}
