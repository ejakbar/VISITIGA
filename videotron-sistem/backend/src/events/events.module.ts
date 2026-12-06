import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Role } from '@prisma/client';
import { Server, Socket } from 'socket.io';
import {
  ACCESS_TOKEN_COOKIE_NAME,
  JwtPayload,
} from '../auth/strategies/jwt.strategy';
import { Public } from '../common/decorators/public.decorator';

function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      result[key] = decodeURIComponent(val);
    }
  }
  return result;
}

export interface RealtimeNotificationPayload {
  id: string;
  event: string;
  title: string;
  message: string;
  targetRoles: Role[];
  data?: unknown;
  timestamp: string;
}

@WebSocketGateway({
  cors: {
    origin: true,
    credentials: true,
  },
})
export class EventsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(EventsGateway.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  handleConnection(client: Socket) {
    const cookies = parseCookieHeader(client.handshake.headers.cookie);
    const authHeader = client.handshake.headers.authorization;
    const bearerToken =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : undefined;
    const token =
      cookies[ACCESS_TOKEN_COOKIE_NAME] ??
      (client.handshake.auth?.token as string | undefined) ??
      bearerToken;

    if (!token) {
      this.logger.warn(`Socket ditolak (tanpa JWT): ${client.id}`);
      client.disconnect(true);
      return;
    }

    try {
      const secret =
        this.configService.get<string>('JWT_SECRET') ??
        'visitiga-media-jwt-secret-key-prd-v1-1-2026';
      const payload = this.jwtService.verify<JwtPayload>(token, { secret });
      if (!payload?.sub || (payload.type && payload.type !== 'access')) {
        client.disconnect(true);
        return;
      }

      client.data.user = payload;
      if (payload.role && Object.values(Role).includes(payload.role as Role)) {
        void client.join(`role:${payload.role}`);
      }
      void client.join(`user:${payload.sub}`);
      this.logger.debug(`Socket client terautentikasi: ${client.id}`);
    } catch {
      this.logger.warn(`Socket ditolak (JWT tidak valid): ${client.id}`);
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.debug(`Socket client terputus: ${client.id}`);
  }

  @Public()
  @SubscribeMessage('joinRole')
  handleJoinRole(@ConnectedSocket() client: Socket) {
    const user = client.data?.user as JwtPayload | undefined;
    if (!user?.sub) {
      client.disconnect(true);
      return { joined: false };
    }
    if (user.role && Object.values(Role).includes(user.role as Role)) {
      void client.join(`role:${user.role}`);
    }
    void client.join(`user:${user.sub}`);
    return { joined: true };
  }

  emitNotification(payload: Omit<RealtimeNotificationPayload, 'id' | 'timestamp'>) {
    if (!this.server) return;

    const fullPayload: RealtimeNotificationPayload = {
      ...payload,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: new Date().toISOString(),
    };

    // Emit HANYA ke room role target (+ SUPER_ADMIN) untuk mencegah kebocoran data lintas role
    const targetRooms = new Set<string>([
      `role:${Role.SUPER_ADMIN}`,
      ...payload.targetRoles.map((role) => `role:${role}`),
    ]);
    for (const room of targetRooms) {
      this.server.to(room).emit(payload.event, fullPayload);
      this.server.to(room).emit('notification', fullPayload);
      this.server.to(room).emit('role.notification', fullPayload);
    }

    // Sinyal sinkronisasi ringan tanpa payload agar dashboard lain tetap auto-refresh aman
    this.emitDataChanged({
      entity: payload.event.split('.')[0] || 'all',
      action: payload.event,
    });
  }

  emitDataChanged(payload: {
    entity: string;
    action: string;
    id?: string;
    data?: unknown;
  }) {
    if (!this.server) return;

    // Kirim sinyal sinkronisasi minimal tanpa payload data sensitif
    this.server.emit('data.changed', {
      entity: payload.entity,
      action: payload.action,
      id: payload.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: new Date().toISOString(),
    });
  }
}

@Global()
@Module({
  imports: [JwtModule.register({})],
  providers: [EventsGateway],
  exports: [EventsGateway],
})
export class EventsModule {}
