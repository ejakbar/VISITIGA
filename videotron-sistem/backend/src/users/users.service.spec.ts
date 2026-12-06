import * as bcrypt from 'bcrypt';
import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.module';
import { EventsGateway } from '../events/events.module';
import { calculateMinStockAlert } from '../warehouse/warehouse.module';
import { resolveProgressiveLockoutMinutes } from '../auth/auth.module';
import { maskEmailAddress } from '../mail/mail.module';

describe('UsersService, Progressive Lockout & Dynamic Stock Formula', () => {
  let service: UsersService;
  let prismaMock: {
    user: {
      findUnique: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
  };
  let redisMock: { del: jest.Mock };

  beforeEach(async () => {
    prismaMock = {
      user: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };
    redisMock = {
      del: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
        {
          provide: RedisService,
          useValue: redisMock,
        },
        {
          provide: EventsGateway,
          useValue: {
            emitDataChanged: jest.fn(),
            emitNotification: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should define UsersService', () => {
    expect(service).toBeDefined();
  });

  it('calculates dynamic minStockAlert accurately (FR-11)', () => {
    expect(calculateMinStockAlert(200, 10)).toBe(20);
    expect(calculateMinStockAlert(80, 15)).toBe(12);
    expect(calculateMinStockAlert(33, 10)).toBe(4);
    expect(calculateMinStockAlert(0, 10)).toBe(0);
  });

  it('enforces progressive lockout tiers accurately (5x->5m, 8x->15m, 10x+->60m)', () => {
    expect(resolveProgressiveLockoutMinutes(1)).toBe(0);
    expect(resolveProgressiveLockoutMinutes(4)).toBe(0);
    expect(resolveProgressiveLockoutMinutes(5)).toBe(5);
    expect(resolveProgressiveLockoutMinutes(6)).toBe(0);
    expect(resolveProgressiveLockoutMinutes(7)).toBe(0);
    expect(resolveProgressiveLockoutMinutes(8)).toBe(15);
    expect(resolveProgressiveLockoutMinutes(9)).toBe(0);
    expect(resolveProgressiveLockoutMinutes(10)).toBe(60);
    expect(resolveProgressiveLockoutMinutes(14)).toBe(60);
  });

  it('masks email addresses safely for 2FA prompts', () => {
    expect(maskEmailAddress('admin@visitigamedia.com')).toBe(
      'ad***@visitigamedia.com',
    );
  });

  it('hashes the new password with bcrypt and revokes refresh token on changePassword', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'u-1',
      name: 'Super Admin',
      username: 'superadmin',
      email: 'superadmin@visitigamedia.com',
      role: 'SUPER_ADMIN',
      branch: 'BANDUNG',
    });
    prismaMock.user.update.mockImplementation(
      async ({ data }: { data: { password: string } }) => ({
        id: 'u-1',
        name: 'Super Admin',
        username: 'superadmin',
        email: 'superadmin@visitigamedia.com',
        role: 'SUPER_ADMIN',
        branch: 'BANDUNG',
        password: data.password,
      }),
    );

    const res = await service.changePassword('u-1', 'RahasiaBaru#2026');

    expect(prismaMock.user.update).toHaveBeenCalledTimes(1);
    const updateArg = prismaMock.user.update.mock.calls[0][0] as {
      data: { password: string; failedLoginAttempts: number; lockedUntil: null };
    };
    expect(updateArg.data.password).not.toBe('RahasiaBaru#2026');
    expect(await bcrypt.compare('RahasiaBaru#2026', updateArg.data.password)).toBe(
      true,
    );
    expect(updateArg.data.failedLoginAttempts).toBe(0);
    expect(updateArg.data.lockedUntil).toBeNull();
    expect(redisMock.del).toHaveBeenCalledWith('auth:refresh:u-1');
    expect(res.user.username).toBe('superadmin');
  });

  it('allows updating user email to an email shared with another account', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'u-2',
      name: 'Admin Demo',
      username: 'admin',
      email: 'admin@visitigamedia.com',
      role: 'ADMIN',
      branch: 'BANDUNG',
    });
    prismaMock.user.update.mockResolvedValue({
      id: 'u-2',
      name: 'Admin Demo',
      username: 'admin',
      email: 'shared@gmail.com',
      role: 'ADMIN',
      branch: 'BANDUNG',
    });

    const updated = await service.update('u-2', { email: 'Shared@Gmail.com' });
    expect(updated.email).toBe('shared@gmail.com');
    expect(prismaMock.user.findFirst).not.toHaveBeenCalled();
  });
});
