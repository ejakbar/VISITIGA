import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  MovementType,
  Prisma,
  Role,
  UnitHardwareType,
  UnitStatus,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { randomInt } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { EventsGateway } from '../events/events.module';
import {
  BranchesService,
  DEFAULT_BRANCH_CODE,
  normalizeBranchCode,
} from '../branches/branches.module';
import { type AuthenticatedUser } from '../common/decorators/current-user.decorator';

export type HardcaseFillStatus = 'EMPTY' | 'PARTIAL' | 'FULL';

export function computeHardcaseFillStatus(
  unitType: UnitHardwareType,
  capacity: number | null | undefined,
  childCount: number,
): HardcaseFillStatus | null {
  if (unitType !== UnitHardwareType.HARDCASE) return null;
  if (childCount <= 0) return 'EMPTY';
  const maxSlots = capacity && capacity > 0 ? capacity : 6;
  return childCount >= maxSlots ? 'FULL' : 'PARTIAL';
}

const UNIT_TYPE_CODE: Record<UnitHardwareType, string> = {
  HARDCASE: 'HC',
  CABINET: 'CB',
  MODULE: 'MD',
  PROCESSOR: 'PR',
  CABLE: 'KL',
  OTHER: 'OT',
};

const BRANCH_SHORT_CODE: Record<string, string> = {
  BANDUNG: 'BD',
  JAKARTA: 'JK',
  YOGYAKARTA: 'YG',
  SURABAYA: 'SB',
};

export function buildSerializedBarcodeUid(
  branch: string,
  unitType: UnitHardwareType,
): string {
  const normalizedBranch = normalizeBranchCode(branch);
  const branchTag =
    BRANCH_SHORT_CODE[normalizedBranch] ??
    (normalizedBranch.slice(0, 2) || 'VG');
  const typeTag = UNIT_TYPE_CODE[unitType] ?? 'UN';
  const rand = randomInt(0, 1_000_000).toString().padStart(6, '0');
  return `${branchTag}-${typeTag}-${rand}`;
}

export class CreateUnitsBatchDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsEnum(UnitHardwareType, {
    message:
      'unitType harus HARDCASE, CABINET, MODULE, PROCESSOR, CABLE, atau OTHER.',
  })
  unitType: UnitHardwareType;

  @Type(() => Number)
  @IsInt({ message: 'Jumlah unit harus bilangan bulat.' })
  @Min(1, { message: 'Minimal membuat 1 unit fisik.' })
  @Max(200, { message: 'Maksimal membuat 200 unit fisik sekaligus.' })
  quantity: number;

  @IsOptional()
  @IsString()
  branch?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([6, 12], {
    message: 'Kapasitas slot Hardcase harus 6 atau 12 kabinet.',
  })
  capacity?: number;

  @IsOptional()
  @IsUUID('4', { message: 'itemId harus berupa UUID SKU inventaris.' })
  itemId?: string;

  @IsOptional()
  @IsString()
  serialPrefix?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsBoolean()
  syncItemStock?: boolean;
}

export class UpdateSerializedUnitDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Nama unit tidak boleh kosong.' })
  name?: string;

  @IsOptional()
  @IsString()
  serialNumber?: string;

  @IsOptional()
  @IsIn([UnitStatus.AVAILABLE, UnitStatus.MAINTENANCE, UnitStatus.DAMAGED], {
    message:
      'Status unit hanya boleh diubah ke AVAILABLE, MAINTENANCE, atau DAMAGED (gunakan Scan Keluar untuk DEPLOYED).',
  })
  status?: 'AVAILABLE' | 'MAINTENANCE' | 'DAMAGED';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([6, 12], { message: 'Kapasitas slot Hardcase harus 6 atau 12 kabinet.' })
  capacity?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class PackHardcaseDto {
  @IsString()
  @IsNotEmpty({ message: 'Barcode Hardcase wajib dipindai.' })
  hardcaseBarcode: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Minimal pindai 1 barcode Kabinet.' })
  @IsString({ each: true })
  cabinetBarcodes: string[];
}

export class UnpackCabinetDto {
  @IsString()
  @IsNotEmpty({ message: 'Barcode Kabinet wajib diisi.' })
  cabinetBarcode: string;
}

export class OutboundScanDto {
  @IsUUID('4', { message: 'siteId target project NOC wajib berupa UUID valid.' })
  siteId: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Minimal pindai 1 barcode unit / Hardcase.' })
  @IsString({ each: true })
  barcodes: string[];

  @IsOptional()
  @IsUUID('4', { message: 'ticketId harus berupa UUID tiket valid.' })
  ticketId?: string;

  @IsOptional()
  @IsString()
  conditionNote?: string;
}

export class ReturnScanDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'Minimal pindai 1 barcode unit / Hardcase.' })
  @IsString({ each: true })
  barcodes: string[];

  @IsOptional()
  @IsIn([UnitStatus.AVAILABLE, UnitStatus.MAINTENANCE, UnitStatus.DAMAGED], {
    message: 'Kondisi kembali harus AVAILABLE, MAINTENANCE, atau DAMAGED.',
  })
  conditionStatus?: 'AVAILABLE' | 'MAINTENANCE' | 'DAMAGED';

  @IsOptional()
  @IsString()
  conditionNote?: string;
}

@Injectable()
export class WarehouseUnitsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventsGateway: EventsGateway,
    @Optional() private readonly branchesService?: BranchesService,
  ) {}

  private assertBranchEditable(
    targetBranch: string,
    currentUser?: AuthenticatedUser,
  ) {
    if (!currentUser) return;
    if (
      currentUser.role !== Role.SUPER_ADMIN &&
      targetBranch !== currentUser.branch
    ) {
      throw new ForbiddenException(
        `Akses Read-Only Lintas Cabang: Unit ini milik Gudang ${targetBranch}. Akun Anda hanya dapat mengubah atau memindai keluar unit milik Gudang ${currentUser.branch}.`,
      );
    }
  }

  private enrichUnit<
    T extends {
      unitType: UnitHardwareType;
      capacity: number | null;
      childCabinets?: Array<{ id: string }>;
      manifests?: Array<{
        id: string;
        siteId: string;
        sourceBranch: string;
        checkoutAt: Date;
        returnedAt: Date | null;
        conditionNote: string | null;
        site: { id: string; name: string; location: string };
        scannedBy: { id: string; name: string; username: string } | null;
      }>;
    },
  >(unit: T) {
    const childCount = unit.childCabinets?.length ?? 0;
    const fillStatus = computeHardcaseFillStatus(
      unit.unitType,
      unit.capacity,
      childCount,
    );
    const activeManifest =
      unit.manifests?.find((m) => m.returnedAt === null) ?? null;

    return {
      ...unit,
      childCount,
      fillStatus,
      activeManifest,
    };
  }

  private unitIncludeConfig() {
    return {
      item: {
        select: {
          id: true,
          sku: true,
          name: true,
          branch: true,
          category: true,
        },
      },
      parentHardcase: {
        select: {
          id: true,
          barcodeUid: true,
          name: true,
          capacity: true,
          status: true,
          branch: true,
        },
      },
      childCabinets: {
        select: {
          id: true,
          barcodeUid: true,
          serialNumber: true,
          name: true,
          unitType: true,
          status: true,
          branch: true,
        },
        orderBy: { barcodeUid: 'asc' as const },
      },
      manifests: {
        where: { returnedAt: null },
        include: {
          site: { select: { id: true, name: true, location: true } },
          scannedBy: { select: { id: true, name: true, username: true } },
        },
        orderBy: { checkoutAt: 'desc' as const },
        take: 1,
      },
    };
  }

  async findAllUnits(filters?: {
    branch?: string;
    unitType?: UnitHardwareType;
    status?: UnitStatus;
    search?: string;
    itemId?: string;
    unpackedOnly?: boolean;
  }) {
    const where: Prisma.InventoryUnitWhereInput = {};
    if (filters?.branch) where.branch = filters.branch;
    if (filters?.unitType) where.unitType = filters.unitType;
    if (filters?.status) where.status = filters.status;
    if (filters?.itemId) where.itemId = filters.itemId;
    if (filters?.unpackedOnly) where.parentHardcaseId = null;

    if (filters?.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { barcodeUid: { contains: q, mode: 'insensitive' } },
        { name: { contains: q, mode: 'insensitive' } },
        { serialNumber: { contains: q, mode: 'insensitive' } },
      ];
    }

    const units = await this.prisma.inventoryUnit.findMany({
      where,
      include: this.unitIncludeConfig(),
      orderBy: [{ createdAt: 'desc' }, { barcodeUid: 'asc' }],
    });

    return units.map((u) => this.enrichUnit(u));
  }

  async findByBarcode(rawBarcode: string) {
    const barcodeUid = rawBarcode.trim().toUpperCase();
    if (!barcodeUid) {
      throw new BadRequestException('Kode barcode tidak boleh kosong.');
    }

    const unit = await this.prisma.inventoryUnit.findUnique({
      where: { barcodeUid },
      include: this.unitIncludeConfig(),
    });

    if (!unit) {
      throw new NotFoundException(
        `Unit dengan barcode "${barcodeUid}" tidak ditemukan.`,
      );
    }

    return this.enrichUnit(unit);
  }

  async createUnitsBatch(
    dto: CreateUnitsBatchDto,
    currentUser?: AuthenticatedUser,
  ) {
    let targetBranch = currentUser?.branch ?? DEFAULT_BRANCH_CODE;
    if (currentUser?.role === Role.SUPER_ADMIN && dto.branch?.trim()) {
      targetBranch = this.branchesService
        ? await this.branchesService.assertValidBranchCode(dto.branch)
        : normalizeBranchCode(dto.branch);
    } else if (dto.branch?.trim()) {
      const requested = normalizeBranchCode(dto.branch);
      this.assertBranchEditable(requested, currentUser);
      targetBranch = requested;
    }

    if (dto.unitType === UnitHardwareType.HARDCASE) {
      if (dto.capacity !== 6 && dto.capacity !== 12) {
        throw new BadRequestException(
          'Unit bertipe HARDCASE wajib memilih kapasitas slot: 6 atau 12 kabinet.',
        );
      }
    }

    let linkedItemName: string | null = null;
    if (dto.itemId) {
      const linkedItem = await this.prisma.inventoryItem.findUnique({
        where: { id: dto.itemId },
      });
      if (!linkedItem) {
        throw new NotFoundException('Master SKU (itemId) tidak ditemukan.');
      }
      this.assertBranchEditable(linkedItem.branch, currentUser);
      if (linkedItem.branch !== targetBranch) {
        throw new BadRequestException(
          `SKU "${linkedItem.sku}" berada di cabang ${linkedItem.branch}, tidak sesuai dengan cabang unit (${targetBranch}).`,
        );
      }
      linkedItemName = linkedItem.name;
    }

    const resolvedName = dto.name?.trim() || linkedItemName;
    if (!resolvedName) {
      throw new BadRequestException(
        'Nama perangkat wajib diisi jika tidak dihubungkan ke Master Barang.',
      );
    }

    const createdUnits = await this.prisma.$transaction(async (tx) => {
      const unitsToCreate: Prisma.InventoryUnitCreateManyInput[] = [];
      const seenCodes = new Set<string>();
      const trimmedPrefix = dto.serialPrefix?.trim();

      for (let i = 0; i < dto.quantity; i += 1) {
        let code = buildSerializedBarcodeUid(targetBranch, dto.unitType);
        while (seenCodes.has(code)) {
          code = buildSerializedBarcodeUid(targetBranch, dto.unitType);
        }
        seenCodes.add(code);
      }

      const existingRows = await tx.inventoryUnit.findMany({
        where: { barcodeUid: { in: Array.from(seenCodes) } },
        select: { barcodeUid: true },
      });
      if (existingRows.length > 0) {
        const taken = new Set(existingRows.map((r) => r.barcodeUid));
        for (const oldCode of taken) {
          seenCodes.delete(oldCode);
          let nextCode = buildSerializedBarcodeUid(targetBranch, dto.unitType);
          while (seenCodes.has(nextCode) || taken.has(nextCode)) {
            nextCode = buildSerializedBarcodeUid(targetBranch, dto.unitType);
          }
          seenCodes.add(nextCode);
        }
      }

      const finalCodes = Array.from(seenCodes);
      for (let i = 0; i < dto.quantity; i += 1) {
        const serialNumber = trimmedPrefix
          ? `${trimmedPrefix}-${String(i + 1).padStart(3, '0')}`
          : null;

        unitsToCreate.push({
          barcodeUid: finalCodes[i],
          serialNumber,
          name: resolvedName,
          unitType: dto.unitType,
          branch: targetBranch,
          capacity:
            dto.unitType === UnitHardwareType.HARDCASE ? dto.capacity : null,
          status: UnitStatus.AVAILABLE,
          notes: dto.notes?.trim() || null,
          itemId: dto.itemId ?? null,
        });
      }

      await tx.inventoryUnit.createMany({ data: unitsToCreate });

      if (dto.itemId && dto.syncItemStock !== false) {
        await tx.inventoryItem.update({
          where: { id: dto.itemId },
          data: {
            availableStock: { increment: dto.quantity },
          },
        });
        await tx.stockMovement.create({
          data: {
            itemId: dto.itemId,
            type: MovementType.IN,
            quantity: dto.quantity,
            notes: `Registrasi ${dto.quantity} unit barcode (${dto.unitType}) di Gudang ${targetBranch}`,
            userId: currentUser?.id ?? null,
          },
        });
      }

      const codes = Array.from(seenCodes);
      return tx.inventoryUnit.findMany({
        where: { barcodeUid: { in: codes } },
        include: this.unitIncludeConfig(),
        orderBy: { barcodeUid: 'asc' },
      });
    });

    this.eventsGateway.emitDataChanged({
      entity: 'warehouse',
      action: 'createUnitsBatch',
      id: targetBranch,
    });

    return {
      count: createdUnits.length,
      branch: targetBranch,
      units: createdUnits.map((u) => this.enrichUnit(u)),
    };
  }

  async updateUnit(
    id: string,
    dto: UpdateSerializedUnitDto,
    currentUser?: AuthenticatedUser,
  ) {
    const existing = await this.prisma.inventoryUnit.findUnique({
      where: { id },
      include: { childCabinets: { select: { id: true } } },
    });
    if (!existing) {
      throw new NotFoundException(`Unit fisik dengan ID "${id}" tidak ditemukan.`);
    }
    this.assertBranchEditable(existing.branch, currentUser);

    if (existing.status === UnitStatus.DEPLOYED && dto.status) {
      throw new BadRequestException(
        'Unit sedang terpasang di project NOC (DEPLOYED). Gunakan fitur Scan Kembali untuk mengembalikan unit ke gudang.',
      );
    }

    if (
      dto.capacity !== undefined &&
      existing.unitType === UnitHardwareType.HARDCASE &&
      dto.capacity < existing.childCabinets.length
    ) {
      throw new BadRequestException(
        `Tidak dapat menurunkan kapasitas ke ${dto.capacity} karena Hardcase sudah terisi ${existing.childCabinets.length} kabinet.`,
      );
    }

    const updated = await this.prisma.inventoryUnit.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.serialNumber !== undefined
          ? { serialNumber: dto.serialNumber.trim() || null }
          : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.capacity !== undefined &&
        existing.unitType === UnitHardwareType.HARDCASE
          ? { capacity: dto.capacity }
          : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes.trim() || null } : {}),
      },
      include: this.unitIncludeConfig(),
    });

    this.eventsGateway.emitDataChanged({
      entity: 'warehouse',
      action: 'updateUnit',
      id: updated.id,
    });

    return this.enrichUnit(updated);
  }

  async removeUnit(
    id: string,
    currentUser?: AuthenticatedUser,
    decrementStock = false,
  ) {
    const existing = await this.prisma.inventoryUnit.findUnique({
      where: { id },
      include: { childCabinets: { select: { id: true } } },
    });
    if (!existing) {
      throw new NotFoundException(`Unit fisik dengan ID "${id}" tidak ditemukan.`);
    }
    this.assertBranchEditable(existing.branch, currentUser);

    if (existing.status === UnitStatus.DEPLOYED) {
      throw new BadRequestException(
        'Unit sedang berstatus DEPLOYED di project NOC. Kembalikan unit terlebih dahulu sebelum menghapus.',
      );
    }
    if (existing.childCabinets.length > 0) {
      throw new BadRequestException(
        `Hardcase masih berisi ${existing.childCabinets.length} kabinet. Kosongkan kabinet terlebih dahulu sebelum menghapus.`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      if (
        decrementStock &&
        existing.itemId &&
        existing.status === UnitStatus.AVAILABLE
      ) {
        const linked = await tx.inventoryItem.findUnique({
          where: { id: existing.itemId },
          select: { id: true, availableStock: true },
        });
        if (linked && linked.availableStock > 0) {
          await tx.inventoryItem.update({
            where: { id: linked.id },
            data: { availableStock: linked.availableStock - 1 },
          });
        }
      }
      await tx.inventoryUnit.delete({ where: { id } });
    });

    this.eventsGateway.emitDataChanged({
      entity: 'warehouse',
      action: 'removeUnit',
      id,
    });

    return { deleted: true, id };
  }

  // ==========================================
  // HARDCASE <-> CABINET PACKING (6 / 12 SLOT)
  // ==========================================
  async packCabinets(dto: PackHardcaseDto, currentUser?: AuthenticatedUser) {
    const hardcaseCode = dto.hardcaseBarcode.trim().toUpperCase();
    const cabinetCodes = Array.from(
      new Set(
        dto.cabinetBarcodes
          .map((c) => c.trim().toUpperCase())
          .filter(Boolean),
      ),
    );
    if (cabinetCodes.length === 0) {
      throw new BadRequestException('Daftar barcode kabinet tidak valid.');
    }

    const updatedHardcase = await this.prisma.$transaction(async (tx) => {
      const hardcase = await tx.inventoryUnit.findUnique({
        where: { barcodeUid: hardcaseCode },
        include: { childCabinets: { select: { id: true, barcodeUid: true } } },
      });
      if (!hardcase) {
        throw new NotFoundException(
          `Hardcase dengan barcode "${hardcaseCode}" tidak ditemukan.`,
        );
      }
      if (hardcase.unitType !== UnitHardwareType.HARDCASE) {
        throw new BadRequestException(
          `Unit "${hardcase.barcodeUid}" bertipe ${hardcase.unitType}, bukan HARDCASE.`,
        );
      }
      this.assertBranchEditable(hardcase.branch, currentUser);
      if (hardcase.status !== UnitStatus.AVAILABLE) {
        throw new BadRequestException(
          `Hardcase "${hardcase.barcodeUid}" berstatus ${hardcase.status}, tidak dapat dipacking.`,
        );
      }

      const maxCapacity = hardcase.capacity ?? 6;
      const cabinets = await tx.inventoryUnit.findMany({
        where: { barcodeUid: { in: cabinetCodes } },
      });

      const byCode = new Map(cabinets.map((c) => [c.barcodeUid, c]));
      const newlyAddedIds: string[] = [];

      for (const code of cabinetCodes) {
        const cab = byCode.get(code);
        if (!cab) {
          throw new NotFoundException(
            `Kabinet dengan barcode "${code}" tidak ditemukan.`,
          );
        }
        if (cab.unitType !== UnitHardwareType.CABINET) {
          throw new BadRequestException(
            `Unit "${cab.barcodeUid}" bertipe ${cab.unitType}; hanya CABINET yang dapat dimasukkan ke Hardcase.`,
          );
        }
        if (cab.branch !== hardcase.branch) {
          throw new BadRequestException(
            `Kabinet "${cab.barcodeUid}" berasal dari cabang ${cab.branch}, berbeda dengan Hardcase (${hardcase.branch}).`,
          );
        }
        if (cab.status !== UnitStatus.AVAILABLE) {
          throw new BadRequestException(
            `Kabinet "${cab.barcodeUid}" berstatus ${cab.status}, harus AVAILABLE untuk dipacking.`,
          );
        }
        if (cab.parentHardcaseId && cab.parentHardcaseId !== hardcase.id) {
          throw new ConflictException(
            `Kabinet "${cab.barcodeUid}" sudah berada di dalam Hardcase lain.`,
          );
        }
        if (cab.parentHardcaseId !== hardcase.id) {
          newlyAddedIds.push(cab.id);
        }
      }

      const totalAfterPack =
        hardcase.childCabinets.length + newlyAddedIds.length;
      if (totalAfterPack > maxCapacity) {
        throw new BadRequestException(
          `Kapasitas Hardcase "${hardcase.barcodeUid}" maksimal ${maxCapacity} slot (terisi ${hardcase.childCabinets.length}, ingin ditambah ${newlyAddedIds.length}).`,
        );
      }

      if (newlyAddedIds.length > 0) {
        await tx.inventoryUnit.updateMany({
          where: { id: { in: newlyAddedIds } },
          data: { parentHardcaseId: hardcase.id },
        });
      }

      return tx.inventoryUnit.findUniqueOrThrow({
        where: { id: hardcase.id },
        include: this.unitIncludeConfig(),
      });
    });

    this.eventsGateway.emitDataChanged({
      entity: 'warehouse',
      action: 'packCabinets',
      id: updatedHardcase.id,
    });

    return this.enrichUnit(updatedHardcase);
  }

  async unpackCabinet(dto: UnpackCabinetDto, currentUser?: AuthenticatedUser) {
    const code = dto.cabinetBarcode.trim().toUpperCase();
    const cab = await this.prisma.inventoryUnit.findUnique({
      where: { barcodeUid: code },
    });
    if (!cab) {
      throw new NotFoundException(
        `Unit dengan barcode "${code}" tidak ditemukan.`,
      );
    }
    this.assertBranchEditable(cab.branch, currentUser);
    if (!cab.parentHardcaseId) {
      throw new BadRequestException(
        `Kabinet "${cab.barcodeUid}" sedang tidak berada di dalam Hardcase manapun.`,
      );
    }
    if (cab.status === UnitStatus.DEPLOYED) {
      throw new BadRequestException(
        'Kabinet sedang terpasang di project NOC. Lakukan Scan Kembali sebelum mengeluarkan dari Hardcase.',
      );
    }

    const updated = await this.prisma.inventoryUnit.update({
      where: { id: cab.id },
      data: { parentHardcaseId: null },
      include: this.unitIncludeConfig(),
    });

    this.eventsGateway.emitDataChanged({
      entity: 'warehouse',
      action: 'unpackCabinet',
      id: updated.id,
    });

    return this.enrichUnit(updated);
  }

  // ==========================================
  // PROJECT OUTBOUND & RETURN SCAN (GUDANG -> NOC)
  // ==========================================
  async outboundScanToSite(
    dto: OutboundScanDto,
    currentUser?: AuthenticatedUser,
  ) {
    const codes = Array.from(
      new Set(dto.barcodes.map((b) => b.trim().toUpperCase()).filter(Boolean)),
    );
    if (codes.length === 0) {
      throw new BadRequestException('Daftar barcode wajib diisi.');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const site = await tx.videotronSite.findUnique({
        where: { id: dto.siteId },
        select: { id: true, name: true, location: true },
      });
      if (!site) {
        throw new NotFoundException('Titik project NOC tidak ditemukan.');
      }

      if (dto.ticketId) {
        const ticket = await tx.ticket.findUnique({
          where: { id: dto.ticketId },
          select: { id: true },
        });
        if (!ticket) {
          throw new NotFoundException('Tiket yang dipilih tidak ditemukan.');
        }
      }

      const scannedUnits = await tx.inventoryUnit.findMany({
        where: { barcodeUid: { in: codes } },
        include: {
          childCabinets: true,
        },
      });
      const scannedByCode = new Map(scannedUnits.map((u) => [u.barcodeUid, u]));

      const allUnitsMap = new Map<
        string,
        {
          id: string;
          barcodeUid: string;
          name: string;
          unitType: UnitHardwareType;
          branch: string;
          status: UnitStatus;
          itemId: string | null;
        }
      >();

      for (const code of codes) {
        const unit = scannedByCode.get(code);
        if (!unit) {
          throw new NotFoundException(
            `Barcode "${code}" tidak terdaftar di sistem gudang.`,
          );
        }
        this.assertBranchEditable(unit.branch, currentUser);

        allUnitsMap.set(unit.id, unit);

        // Jika memindai Hardcase, otomatis sertakan seluruh Kabinet di dalamnya!
        if (unit.unitType === UnitHardwareType.HARDCASE) {
          for (const child of unit.childCabinets) {
            if (child.status === UnitStatus.AVAILABLE) {
              allUnitsMap.set(child.id, child);
            }
          }
        }
      }

      const targetUnits = Array.from(allUnitsMap.values());
      const nonAvailable = targetUnits.filter(
        (u) => u.status !== UnitStatus.AVAILABLE,
      );
      if (nonAvailable.length > 0) {
        throw new ConflictException(
          `Unit "${nonAvailable[0].barcodeUid}" saat ini berstatus ${nonAvailable[0].status}, tidak dapat dipindai keluar.`,
        );
      }

      const targetIds = targetUnits.map((u) => u.id);
      await tx.inventoryUnit.updateMany({
        where: { id: { in: targetIds } },
        data: { status: UnitStatus.DEPLOYED },
      });

      const now = new Date();
      await tx.projectManifest.createMany({
        data: targetUnits.map((u) => ({
          unitId: u.id,
          siteId: site.id,
          sourceBranch: u.branch,
          scannedById: currentUser?.id ?? null,
          ticketId: dto.ticketId ?? null,
          checkoutAt: now,
          conditionNote: dto.conditionNote?.trim() || null,
        })),
      });

      // Otomatis kurangi availableStock & tambah installedStock di master SKU jika unit terhubung itemId
      const itemCounts = new Map<
        string,
        { count: number; barcodes: string[] }
      >();
      for (const u of targetUnits) {
        if (!u.itemId) continue;
        const entry = itemCounts.get(u.itemId) ?? { count: 0, barcodes: [] };
        entry.count += 1;
        entry.barcodes.push(u.barcodeUid);
        itemCounts.set(u.itemId, entry);
      }

      for (const [itemId, info] of itemCounts.entries()) {
        const masterItem = await tx.inventoryItem.findUnique({
          where: { id: itemId },
        });
        if (!masterItem) continue;
        const deduction = Math.min(masterItem.availableStock, info.count);
        await tx.inventoryItem.update({
          where: { id: itemId },
          data: {
            availableStock: masterItem.availableStock - deduction,
            installedStock: masterItem.installedStock + info.count,
          },
        });
        await tx.stockMovement.create({
          data: {
            itemId,
            type: MovementType.SERVICE_PART_OUT,
            quantity: info.count,
            ticketId: dto.ticketId ?? null,
            userId: currentUser?.id ?? null,
            notes: `Scan keluar project NOC "${site.name}" (${info.barcodes.join(', ')})`,
          },
        });
      }

      const createdManifests = await tx.projectManifest.findMany({
        where: {
          siteId: site.id,
          unitId: { in: targetIds },
          returnedAt: null,
        },
        include: {
          unit: {
            select: {
              id: true,
              barcodeUid: true,
              name: true,
              unitType: true,
              branch: true,
              parentHardcaseId: true,
            },
          },
        },
      });

      return {
        site,
        deployedCount: targetUnits.length,
        manifests: createdManifests,
      };
    });

    this.eventsGateway.emitNotification({
      event: 'manifest.outbound',
      title: 'Perangkat Terpasang di Project NOC',
      message: `${result.deployedCount} unit perangkat telah dipindai keluar menuju site "${result.site.name}".`,
      targetRoles: [Role.PIC, Role.ADMIN, Role.GUDANG],
      data: result,
    });
    this.eventsGateway.emitDataChanged({
      entity: 'warehouse',
      action: 'outboundScan',
      id: result.site.id,
    });
    this.eventsGateway.emitDataChanged({
      entity: 'noc',
      action: 'outboundScan',
      id: result.site.id,
    });

    return result;
  }

  async returnScanFromSite(
    dto: ReturnScanDto,
    currentUser?: AuthenticatedUser,
  ) {
    const codes = Array.from(
      new Set(dto.barcodes.map((b) => b.trim().toUpperCase()).filter(Boolean)),
    );
    if (codes.length === 0) {
      throw new BadRequestException('Daftar barcode wajib diisi.');
    }

    const nextStatus = dto.conditionStatus ?? UnitStatus.AVAILABLE;

    const result = await this.prisma.$transaction(async (tx) => {
      const scannedUnits = await tx.inventoryUnit.findMany({
        where: { barcodeUid: { in: codes } },
        include: {
          childCabinets: true,
        },
      });
      const byCode = new Map(scannedUnits.map((u) => [u.barcodeUid, u]));

      const allUnitsMap = new Map<
        string,
        {
          id: string;
          barcodeUid: string;
          name: string;
          branch: string;
          status: UnitStatus;
          itemId: string | null;
        }
      >();

      for (const code of codes) {
        const unit = byCode.get(code);
        if (!unit) {
          throw new NotFoundException(
            `Barcode "${code}" tidak terdaftar di sistem gudang.`,
          );
        }
        this.assertBranchEditable(unit.branch, currentUser);
        allUnitsMap.set(unit.id, unit);

        if (unit.unitType === UnitHardwareType.HARDCASE) {
          for (const child of unit.childCabinets) {
            if (child.status === UnitStatus.DEPLOYED) {
              allUnitsMap.set(child.id, child);
            }
          }
        }
      }

      const targetUnits = Array.from(allUnitsMap.values());
      const notDeployed = targetUnits.filter(
        (u) => u.status !== UnitStatus.DEPLOYED,
      );
      if (notDeployed.length > 0) {
        throw new BadRequestException(
          `Unit "${notDeployed[0].barcodeUid}" saat ini berstatus ${notDeployed[0].status}, bukan DEPLOYED.`,
        );
      }

      const targetIds = targetUnits.map((u) => u.id);
      const openManifests = await tx.projectManifest.findMany({
        where: { unitId: { in: targetIds }, returnedAt: null },
        include: { site: { select: { id: true, name: true } } },
      });

      const now = new Date();
      await tx.projectManifest.updateMany({
        where: { unitId: { in: targetIds }, returnedAt: null },
        data: {
          returnedAt: now,
          ...(dto.conditionNote?.trim()
            ? { conditionNote: dto.conditionNote.trim() }
            : {}),
        },
      });

      await tx.inventoryUnit.updateMany({
        where: { id: { in: targetIds } },
        data: { status: nextStatus },
      });

      const itemCounts = new Map<
        string,
        { count: number; barcodes: string[] }
      >();
      for (const u of targetUnits) {
        if (!u.itemId) continue;
        const entry = itemCounts.get(u.itemId) ?? { count: 0, barcodes: [] };
        entry.count += 1;
        entry.barcodes.push(u.barcodeUid);
        itemCounts.set(u.itemId, entry);
      }

      const siteNames = Array.from(
        new Set(openManifests.map((m) => m.site.name)),
      ).join(', ');

      for (const [itemId, info] of itemCounts.entries()) {
        const masterItem = await tx.inventoryItem.findUnique({
          where: { id: itemId },
        });
        if (!masterItem) continue;
        const nextInstalled = Math.max(0, masterItem.installedStock - info.count);
        const nextAvailable =
          nextStatus === UnitStatus.AVAILABLE
            ? masterItem.availableStock + info.count
            : masterItem.availableStock;

        await tx.inventoryItem.update({
          where: { id: itemId },
          data: {
            availableStock: nextAvailable,
            installedStock: nextInstalled,
          },
        });
        await tx.stockMovement.create({
          data: {
            itemId,
            type:
              nextStatus === UnitStatus.DAMAGED
                ? MovementType.DAMAGED_OUT
                : MovementType.IN,
            quantity: info.count,
            userId: currentUser?.id ?? null,
            notes: `Scan kembali dari project "${siteNames || '-'}" dengan status ${nextStatus} (${info.barcodes.join(', ')})`,
          },
        });
      }

      return {
        returnedCount: targetUnits.length,
        conditionStatus: nextStatus,
        returnedUnitIds: targetIds,
      };
    });

    this.eventsGateway.emitDataChanged({
      entity: 'warehouse',
      action: 'returnScan',
    });
    this.eventsGateway.emitDataChanged({
      entity: 'noc',
      action: 'returnScan',
    });

    return result;
  }
}
