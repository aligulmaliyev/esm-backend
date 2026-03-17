import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../users/user.entity';
import { RefreshToken } from '../entities/refresh-token.entity';
import type { JwtPayload } from '../../shared/types/auth.types';

export type AuthenticatedUser = User & { currentSessionId?: string };

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    @InjectRepository(User)
    private userRepo: Repository<User>,
    @InjectRepository(RefreshToken)
    private refreshRepo: Repository<RefreshToken>,
    private configService: ConfigService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    const user = await this.userRepo.findOne({ where: { id: payload.sub } });
    if (!user || !user.isActive) throw new UnauthorizedException();

    // Check if the session (refresh token) has been revoked
    if (payload.sessionId) {
      const session = await this.refreshRepo.findOne({
        where: { id: payload.sessionId },
        select: ['id', 'isRevoked'],
      });
      if (!session || session.isRevoked) {
        throw new UnauthorizedException('Sessiya sonlandırılıb');
      }

      // Throttled lastActive update — only update if last update was > 5 min ago
      const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);
      if (!session.lastActive || session.lastActive < fiveMinAgo) {
        await this.refreshRepo.update(payload.sessionId, {
          lastActive: new Date(),
        });
      }
    }

    const authenticatedUser = user as AuthenticatedUser;
    authenticatedUser.currentSessionId = payload.sessionId;
    return authenticatedUser;
  }
}
