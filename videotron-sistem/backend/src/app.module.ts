import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { InternalSyncController } from './internal-sync.controller';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';
import { MailModule } from './mail/mail.module';
import { EventsModule } from './events/events.module';
import { BranchesModule } from './branches/branches.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { UploadsModule } from './uploads/uploads.module';
import { CmsModule } from './cms/cms.module';
import { ServiceOrdersModule } from './service-orders/service-orders.module';
import { WarehouseModule } from './warehouse/warehouse.module';
import { NocModule } from './noc/noc.module';
import { TicketsModule } from './tickets/tickets.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: 120,
      },
    ]),
    PrismaModule,
    RedisModule,
    MailModule,
    EventsModule,
    BranchesModule,
    AuthModule,
    UsersModule,
    UploadsModule,
    CmsModule,
    ServiceOrdersModule,
    WarehouseModule,
    NocModule,
    TicketsModule,
  ],
  controllers: [AppController, InternalSyncController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule {}
