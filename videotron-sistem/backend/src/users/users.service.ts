import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.module';
import { EventsGateway } from '../events/events.module';
import {
  BranchesService,
  DEFAULT_BRANCH_CODE,
  normalizeBranchCode,
} from '../branches/branches.module';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

const USER_SAFE_SELECT = {
  id: true,
  name: true,
  username: true,
  email: true,
  avatarUrl: true,
  role: true,
  branch: true,
  twoFactorEnabled: true,
  failedLoginAttempts: true,
  lockedUntil: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly eventsGateway: EventsGateway,
    @Optional() private readonly branchesService?: BranchesService,
  ) {}

  async create(createUserDto: CreateUserDto) {
    const normalizedEmail = createUserDto.email.trim().toLowerCase();
    const normalizedUsername = createUserDto.username.trim();

    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [{ username: normalizedUsername }, { email: normalizedEmail }],
      },
    });
    if (existing) {
      throw new ConflictException(
        existing.username === normalizedUsername
          ? `Username "${normalizedUsername}" sudah digunakan.`
          : `Email "${normalizedEmail}" sudah digunakan.`,
      );
    }

    const hashedPassword = await bcrypt.hash(createUserDto.password, 10);

    let branchCode = DEFAULT_BRANCH_CODE;
    if (createUserDto.branch) {
      branchCode = this.branchesService
        ? await this.branchesService.assertValidBranchCode(createUserDto.branch)
        : normalizeBranchCode(createUserDto.branch);
    }

    const created = await this.prisma.user.create({
      data: {
        name: createUserDto.name.trim(),
        username: normalizedUsername,
        email: normalizedEmail,
        password: hashedPassword,
        role: createUserDto.role ?? Role.PIC,
        branch: branchCode,
        twoFactorEnabled: true, // Wajib 2FA untuk seluruh pengguna internal
      },
      select: USER_SAFE_SELECT,
    });
    this.eventsGateway.emitDataChanged({
      entity: 'user',
      action: 'create',
      id: created.id,
    });
    return created;
  }

  findAll(role?: Role, branch?: string) {
    const normalizedBranch = branch?.trim()
      ? normalizeBranchCode(branch) || undefined
      : undefined;
    return this.prisma.user.findMany({
      where: {
        ...(role ? { role } : {}),
        ...(normalizedBranch ? { branch: normalizedBranch } : {}),
      },
      select: USER_SAFE_SELECT,
      orderBy: { createdAt: 'asc' },
    });
  }

  findAllPics(branch?: string) {
    return this.findAll(Role.PIC, branch);
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: USER_SAFE_SELECT,
    });
    if (!user) {
      throw new NotFoundException(`Pengguna dengan ID "${id}" tidak ditemukan.`);
    }
    return user;
  }

  async update(id: string, updateUserDto: UpdateUserDto) {
    await this.findOne(id);

    if (updateUserDto.username) {
      const duplicate = await this.prisma.user.findFirst({
        where: {
          username: updateUserDto.username.trim(),
          NOT: { id },
        },
      });
      if (duplicate) {
        throw new ConflictException(
          `Username "${updateUserDto.username}" sudah digunakan pengguna lain.`,
        );
      }
    }

    if (updateUserDto.email) {
      const normalizedEmail = updateUserDto.email.trim().toLowerCase();
      const duplicateEmail = await this.prisma.user.findFirst({
        where: {
          email: normalizedEmail,
          NOT: { id },
        },
      });
      if (duplicateEmail) {
        throw new ConflictException(
          `Email "${normalizedEmail}" sudah digunakan pengguna lain.`,
        );
      }
    }

    const data: Record<string, unknown> = {};
    if (updateUserDto.name !== undefined) data.name = updateUserDto.name.trim();
    if (updateUserDto.username !== undefined)
      data.username = updateUserDto.username.trim();
    if (updateUserDto.email !== undefined)
      data.email = updateUserDto.email.trim().toLowerCase();
    if (updateUserDto.role !== undefined) data.role = updateUserDto.role;
    if (updateUserDto.branch !== undefined) {
      data.branch = this.branchesService
        ? await this.branchesService.assertValidBranchCode(updateUserDto.branch)
        : normalizeBranchCode(updateUserDto.branch);
    }
    if (updateUserDto.password !== undefined) {
      if (updateUserDto.password.trim().length < 6) {
        throw new BadRequestException(
          'Password baru minimal 6 karakter dan tidak boleh hanya berisi spasi.',
        );
      }
      data.password = await bcrypt.hash(updateUserDto.password, 10);
      data.failedLoginAttempts = 0;
      data.lockedUntil = null;
      await this.redisService.del(`auth:refresh:${id}`);
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data,
      select: USER_SAFE_SELECT,
    });
    this.eventsGateway.emitDataChanged({
      entity: 'user',
      action: 'update',
      id: updated.id,
    });
    return updated;
  }

  async changePassword(id: string, newPassword: string) {
    if (!newPassword || newPassword.trim().length < 6) {
      throw new BadRequestException(
        'Password baru minimal 6 karakter dan tidak boleh hanya berisi spasi.',
      );
    }

    await this.findOne(id);
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await this.redisService.del(`auth:refresh:${id}`);

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        password: hashedPassword,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
      select: USER_SAFE_SELECT,
    });

    this.eventsGateway.emitDataChanged({
      entity: 'user',
      action: 'changePassword',
      id: updated.id,
    });

    return {
      message: `Password akun "@${updated.username}" berhasil diubah dan di-hash ulang.`,
      user: updated,
    };
  }

  async unlockAccount(id: string) {
    await this.findOne(id);
    await this.redisService.del(`auth:refresh:${id}`);

    const unlocked = await this.prisma.user.update({
      where: { id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
      select: USER_SAFE_SELECT,
    });
    this.eventsGateway.emitDataChanged({
      entity: 'user',
      action: 'unlock',
      id: unlocked.id,
    });

    return {
      message: `Akun "${unlocked.username}" telah berhasil dibuka kembali (unlocked).`,
      user: unlocked,
    };
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.redisService.del(`auth:refresh:${id}`);
    const deleted = await this.prisma.user.delete({
      where: { id },
      select: USER_SAFE_SELECT,
    });
    this.eventsGateway.emitDataChanged({
      entity: 'user',
      action: 'remove',
      id,
    });
    return deleted;
  }
}
