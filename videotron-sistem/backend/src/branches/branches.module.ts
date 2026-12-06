import {
  BadRequestException,
  ConflictException,
  Controller,
  Delete,
  Get,
  Global,
  Injectable,
  Logger,
  Module,
  NotFoundException,
  OnModuleInit,
  Optional,
  Param,
  Patch,
  Post,
  Query,
  Body,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { BranchOffice, Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { EventsGateway } from '../events/events.module';
import { PrismaService } from '../prisma/prisma.service';

export const DEFAULT_BRANCH_CODE = 'BANDUNG';

export const INITIAL_BRANCH_OFFICES: Array<{
  code: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  latitude: number;
  longitude: number;
  isHeadOffice: boolean;
}> = [
  {
    code: 'BANDUNG',
    name: 'Cabang Bandung (Pusat)',
    city: 'Bandung',
    address: 'Jl. Soekarno Hatta No. 123, Bandung, Jawa Barat',
    phone: '022-7500123',
    latitude: -6.9175,
    longitude: 107.6191,
    isHeadOffice: true,
  },
  {
    code: 'JAKARTA',
    name: 'Cabang Jakarta',
    city: 'Jakarta',
    address: 'Jakarta Selatan, DKI Jakarta',
    phone: '021-5500123',
    latitude: -6.2088,
    longitude: 106.8456,
    isHeadOffice: false,
  },
  {
    code: 'YOGYAKARTA',
    name: 'Cabang Yogyakarta',
    city: 'Yogyakarta',
    address: 'Kota Yogyakarta, DI Yogyakarta',
    phone: '0274-550123',
    latitude: -7.7956,
    longitude: 110.3695,
    isHeadOffice: false,
  },
  {
    code: 'SURABAYA',
    name: 'Cabang Surabaya',
    city: 'Surabaya',
    address: 'Kota Surabaya, Jawa Timur',
    phone: '031-5500123',
    latitude: -7.2575,
    longitude: 112.7521,
    isHeadOffice: false,
  },
];

export function normalizeBranchCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/^CABANG[\s_-]+/, '')
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
}

export class CreateBranchOfficeDto {
  @IsOptional()
  @IsString()
  @MaxLength(32, { message: 'Kode cabang maksimal 32 karakter.' })
  code?: string;

  @IsString()
  @IsNotEmpty({ message: 'Nama kantor cabang wajib diisi.' })
  @MinLength(2, { message: 'Nama kantor cabang minimal 2 karakter.' })
  @MaxLength(120, { message: 'Nama kantor cabang maksimal 120 karakter.' })
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(80, { message: 'Nama kota maksimal 80 karakter.' })
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Alamat maksimal 500 karakter.' })
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40, { message: 'Nomor telepon maksimal 40 karakter.' })
  phone?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Latitude harus berupa angka.' })
  @Min(-90, { message: 'Latitude minimal -90.' })
  @Max(90, { message: 'Latitude maksimal 90.' })
  latitude?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Longitude harus berupa angka.' })
  @Min(-180, { message: 'Longitude minimal -180.' })
  @Max(180, { message: 'Longitude maksimal 180.' })
  longitude?: number | null;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isHeadOffice?: boolean;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateBranchOfficeDto {
  @IsOptional()
  @IsString()
  @MinLength(2, { message: 'Nama kantor cabang minimal 2 karakter.' })
  @MaxLength(120, { message: 'Nama kantor cabang maksimal 120 karakter.' })
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80, { message: 'Nama kota maksimal 80 karakter.' })
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Alamat maksimal 500 karakter.' })
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40, { message: 'Nomor telepon maksimal 40 karakter.' })
  phone?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Latitude harus berupa angka.' })
  @Min(-90, { message: 'Latitude minimal -90.' })
  @Max(90, { message: 'Latitude maksimal 90.' })
  latitude?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Longitude harus berupa angka.' })
  @Min(-180, { message: 'Longitude minimal -180.' })
  @Max(180, { message: 'Longitude maksimal 180.' })
  longitude?: number | null;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isHeadOffice?: boolean;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isActive?: boolean;
}

export interface BranchOfficeWithUsage extends BranchOffice {
  usage: {
    users: number;
    inventoryItems: number;
    tickets: number;
  };
}

@Injectable()
export class BranchesService implements OnModuleInit {
  private readonly logger = new Logger(BranchesService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly eventsGateway?: EventsGateway,
  ) {}

  async onModuleInit() {
    try {
      const existingCount = await this.prisma.branchOffice.count();
      if (existingCount === 0) {
        for (const office of INITIAL_BRANCH_OFFICES) {
          await this.prisma.branchOffice.upsert({
            where: { code: office.code },
            update: {},
            create: {
              code: office.code,
              name: office.name,
              city: office.city,
              address: office.address,
              phone: office.phone,
              latitude: office.latitude,
              longitude: office.longitude,
              isHeadOffice: office.isHeadOffice,
              isActive: true,
            },
          });
        }
        this.logger.log('Seed awal lokasi kantor cabang berhasil dibuat.');
      }
    } catch (error) {
      this.logger.warn(
        `Gagal melakukan auto-seed lokasi kantor cabang saat startup: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  async findAll(includeInactive = false): Promise<BranchOffice[]> {
    return this.prisma.branchOffice.findMany({
      where: includeInactive ? undefined : { isActive: true },
      orderBy: [{ isHeadOffice: 'desc' }, { name: 'asc' }],
    });
  }

  async findAllWithUsage(): Promise<BranchOfficeWithUsage[]> {
    const [branches, userCounts, itemCounts, ticketCounts] = await Promise.all([
      this.prisma.branchOffice.findMany({
        orderBy: [{ isHeadOffice: 'desc' }, { name: 'asc' }],
      }),
      this.prisma.user.groupBy({
        by: ['branch'],
        _count: { _all: true },
      }),
      this.prisma.inventoryItem.groupBy({
        by: ['branch'],
        _count: { _all: true },
      }),
      this.prisma.ticket.groupBy({
        by: ['branch'],
        _count: { _all: true },
      }),
    ]);

    const userMap = new Map(userCounts.map((row) => [row.branch, row._count._all]));
    const itemMap = new Map(itemCounts.map((row) => [row.branch, row._count._all]));
    const ticketMap = new Map(
      ticketCounts.map((row) => [row.branch, row._count._all]),
    );

    return branches.map((branch) => ({
      ...branch,
      usage: {
        users: userMap.get(branch.code) ?? 0,
        inventoryItems: itemMap.get(branch.code) ?? 0,
        tickets: ticketMap.get(branch.code) ?? 0,
      },
    }));
  }

  async findOne(idOrCode: string): Promise<BranchOffice> {
    const trimmed = idOrCode.trim();
    const normalizedCode = normalizeBranchCode(trimmed);
    const branch = await this.prisma.branchOffice.findFirst({
      where: {
        OR: [{ id: trimmed }, ...(normalizedCode ? [{ code: normalizedCode }] : [])],
      },
    });
    if (!branch) {
      throw new NotFoundException('Lokasi kantor cabang tidak ditemukan.');
    }
    return branch;
  }

  async resolveValidBranchCode(
    rawBranch?: string | null,
    options?: { allowInactive?: boolean },
  ): Promise<string | undefined> {
    if (!rawBranch || !rawBranch.trim()) {
      return undefined;
    }
    const normalized = normalizeBranchCode(rawBranch);
    if (!normalized) {
      return undefined;
    }
    const branch = await this.prisma.branchOffice.findUnique({
      where: { code: normalized },
      select: { code: true, isActive: true },
    });
    if (!branch) {
      return undefined;
    }
    if (!options?.allowInactive && !branch.isActive) {
      return undefined;
    }
    return branch.code;
  }

  async assertValidBranchCode(
    rawBranch: string,
    options?: { allowInactive?: boolean },
  ): Promise<string> {
    const normalized = normalizeBranchCode(rawBranch);
    if (!normalized) {
      throw new BadRequestException('Kode kantor cabang tidak valid.');
    }

    const branch = await this.prisma.branchOffice.findUnique({
      where: { code: normalized },
      select: { code: true, isActive: true, name: true },
    });

    if (!branch) {
      const available = await this.findAll(!options?.allowInactive ? false : true);
      const listText = available.map((b) => b.code).join(', ');
      throw new BadRequestException(
        `Kantor cabang "${rawBranch}" tidak terdaftar.${listText ? ` Pilihan aktif: ${listText}.` : ''}`,
      );
    }

    if (!options?.allowInactive && !branch.isActive) {
      throw new BadRequestException(
        `Kantor cabang "${branch.name}" sedang nonaktif. Pilih cabang lain yang masih aktif.`,
      );
    }

    return branch.code;
  }

  async create(dto: CreateBranchOfficeDto): Promise<BranchOffice> {
    const name = dto.name.trim();
    const city = dto.city?.trim() || undefined;
    const rawCode = dto.code?.trim() || city || name;
    const code = normalizeBranchCode(rawCode);

    if (code.length < 2) {
      throw new BadRequestException(
        'Kode cabang minimal 2 karakter huruf/angka.',
      );
    }

    const existing = await this.prisma.branchOffice.findUnique({
      where: { code },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(
        `Kode kantor cabang "${code}" sudah terdaftar.`,
      );
    }

    const isHeadOffice = dto.isHeadOffice ?? false;
    const isActive = dto.isActive ?? true;

    const created = await this.prisma.$transaction(async (tx) => {
      if (isHeadOffice) {
        await tx.branchOffice.updateMany({
          where: { isHeadOffice: true },
          data: { isHeadOffice: false },
        });
      }

      return tx.branchOffice.create({
        data: {
          code,
          name,
          city: city ?? null,
          address: dto.address?.trim() || null,
          phone: dto.phone?.trim() || null,
          latitude:
            typeof dto.latitude === 'number' && Number.isFinite(dto.latitude)
              ? dto.latitude
              : null,
          longitude:
            typeof dto.longitude === 'number' && Number.isFinite(dto.longitude)
              ? dto.longitude
              : null,
          isHeadOffice,
          isActive,
        },
      });
    });

    this.eventsGateway?.emitDataChanged({
      entity: 'branch',
      action: 'branch.created',
      id: created.id,
    });

    return created;
  }

  async update(id: string, dto: UpdateBranchOfficeDto): Promise<BranchOffice> {
    const existing = await this.prisma.branchOffice.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Lokasi kantor cabang tidak ditemukan.');
    }

    if (dto.isActive === false && existing.isActive) {
      const otherActiveCount = await this.prisma.branchOffice.count({
        where: { isActive: true, id: { not: id } },
      });
      if (otherActiveCount === 0) {
        throw new BadRequestException(
          'Minimal harus ada satu kantor cabang yang aktif.',
        );
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.isHeadOffice === true && !existing.isHeadOffice) {
        await tx.branchOffice.updateMany({
          where: { isHeadOffice: true, id: { not: id } },
          data: { isHeadOffice: false },
        });
      }

      return tx.branchOffice.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.city !== undefined
            ? { city: dto.city.trim() || null }
            : {}),
          ...(dto.address !== undefined
            ? { address: dto.address.trim() || null }
            : {}),
          ...(dto.phone !== undefined
            ? { phone: dto.phone.trim() || null }
            : {}),
          ...(dto.latitude !== undefined
            ? {
                latitude:
                  typeof dto.latitude === 'number' &&
                  Number.isFinite(dto.latitude)
                    ? dto.latitude
                    : null,
              }
            : {}),
          ...(dto.longitude !== undefined
            ? {
                longitude:
                  typeof dto.longitude === 'number' &&
                  Number.isFinite(dto.longitude)
                    ? dto.longitude
                    : null,
              }
            : {}),
          ...(dto.isHeadOffice !== undefined
            ? { isHeadOffice: dto.isHeadOffice }
            : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        },
      });
    });

    this.eventsGateway?.emitDataChanged({
      entity: 'branch',
      action: 'branch.updated',
      id: updated.id,
    });

    return updated;
  }

  async remove(id: string): Promise<{ deleted: boolean; id: string }> {
    const existing = await this.prisma.branchOffice.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Lokasi kantor cabang tidak ditemukan.');
    }

    if (existing.isHeadOffice) {
      throw new BadRequestException(
        'Kantor pusat tidak dapat dihapus. Pindahkan status kantor pusat ke cabang lain terlebih dahulu.',
      );
    }

    const [usersCount, inventoryCount, ticketsCount] = await Promise.all([
      this.prisma.user.count({ where: { branch: existing.code } }),
      this.prisma.inventoryItem.count({ where: { branch: existing.code } }),
      this.prisma.ticket.count({ where: { branch: existing.code } }),
    ]);

    if (usersCount > 0 || inventoryCount > 0 || ticketsCount > 0) {
      throw new BadRequestException(
        `Cabang "${existing.name}" masih digunakan oleh ${usersCount} akun, ${inventoryCount} barang gudang, dan ${ticketsCount} tiket. Nonaktifkan saja cabang ini jika sudah tidak beroperasi.`,
      );
    }

    await this.prisma.branchOffice.delete({ where: { id } });

    this.eventsGateway?.emitDataChanged({
      entity: 'branch',
      action: 'branch.deleted',
      id,
    });

    return { deleted: true, id };
  }
}

@Controller('branches')
export class BranchesController {
  constructor(private readonly branchesService: BranchesService) {}

  @Get()
  findAll(@Query('includeInactive') includeInactive?: string) {
    return this.branchesService.findAll(includeInactive === 'true');
  }

  @Get('manage')
  @Roles(Role.SUPER_ADMIN)
  findAllForManagement() {
    return this.branchesService.findAllWithUsage();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.branchesService.findOne(id);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN)
  create(@Body() dto: CreateBranchOfficeDto) {
    return this.branchesService.create(dto);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN)
  update(@Param('id') id: string, @Body() dto: UpdateBranchOfficeDto) {
    return this.branchesService.update(id, dto);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN)
  remove(@Param('id') id: string) {
    return this.branchesService.remove(id);
  }
}

@Global()
@Module({
  controllers: [BranchesController],
  providers: [BranchesService],
  exports: [BranchesService],
})
export class BranchesModule {}
