import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import type { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';

export const ACCESS_TOKEN_COOKIE_NAME = 'visitiga_access_token';
export const REFRESH_TOKEN_COOKIE_NAME = 'visitiga_refresh_token';

export interface JwtPayload {
  sub: string;
  username: string;
  role: string;
  sid?: string;
  type?: 'access' | 'refresh';
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        (req: Request) =>
          (req?.cookies?.[ACCESS_TOKEN_COOKIE_NAME] as string | undefined) ??
          null,
      ]),
      ignoreExpiration: false,
      secretOrKey:
        configService.get<string>('JWT_SECRET') ??
        'visitiga-media-jwt-secret-key-prd-v1-1-2026',
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    if (payload.type && payload.type !== 'access') {
      throw new UnauthorizedException('Tipe token tidak valid untuk akses API.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        name: true,
        username: true,
        role: true,
        branch: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('Pengguna tidak ditemukan atau tidak aktif.');
    }

    return user;
  }
}
