import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Optional,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { PartialType } from '@nestjs/mapped-types';
import {
  InventoryItem,
  ItemCategory,
  MovementType,
  Prisma,
  Role,
  UnitHardwareType,
  UnitStatus,
  WarehouseSubCategory,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import type { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { EventsGateway } from '../events/events.module';
import {
  BranchesService,
  DEFAULT_BRANCH_CODE,
  normalizeBranchCode,
} from '../branches/branches.module';
import { Roles } from '../common/decorators/roles.decorator';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../common/decorators/current-user.decorator';
import {
  CreateUnitsBatchDto,
  OutboundScanDto,
  PackHardcaseDto,
  ReturnScanDto,
  UnpackCabinetDto,
  UpdateSerializedUnitDto,
  WarehouseUnitsService,
} from './warehouse-units.service';

export function calculateMinStockAlert(
  installedStock: number,
  minStockPercent?: number | null,
): number {
  const percent = minStockPercent ?? 10.0;
  if (installedStock <= 0 || percent <= 0) {
    return 0;
  }
  return Math.ceil(installedStock * (percent / 100));
}

export type InventoryItemWithSub = InventoryItem & {
  subCategory: WarehouseSubCategory | null;
};

export function enrichInventoryItem<T extends InventoryItemWithSub>(item: T) {
  const minStockPercent = item.subCategory?.minStockPercent ?? 10.0;
  const minStockAlert = calculateMinStockAlert(
    item.installedStock,
    minStockPercent,
  );
  const totalStock = item.availableStock + item.installedStock;
  const isLowStock = item.availableStock < minStockAlert;

  return {
    ...item,
    minStockPercent,
    minStockAlert,
    totalStock,
    isLowStock,
  };
}

export class CreateSubCategoryDto {
  @IsString()
  @IsNotEmpty({ message: 'Nama sub-kategori gudang wajib diisi.' })
  name: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0, { message: 'Persentase stok minimum tidak boleh negatif.' })
  @Max(100, { message: 'Persentase stok minimum maksimal 100%.' })
  minStockPercent?: number;
}

export class UpdateSubCategoryDto extends PartialType(CreateSubCategoryDto) {}

export class CreateInventoryItemDto {
  @IsString()
  @IsNotEmpty({ message: 'Kode SKU wajib diisi.' })
  sku: string;

  @IsOptional()
  @IsString({ message: 'Kode cabang harus berupa teks.' })
  branch?: string;

  @IsString()
  @IsNotEmpty({ message: 'Nama barang inventaris wajib diisi.' })
  name: string;

  @IsEnum(ItemCategory, {
    message:
      'Kategori harus SPAREPART_ASSET, TOOLS_EQUIPMENT, atau CONSUMABLE.',
  })
  category: ItemCategory;

  @IsOptional()
  @IsUUID('4', { message: 'subCategoryId harus berupa UUID yang valid.' })
  subCategoryId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0, { message: 'availableStock minimal 0.' })
  availableStock?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0, { message: 'installedStock minimal 0.' })
  installedStock?: number;

  @IsOptional()
  @IsString()
  description?: string;
}

export class UpdateInventoryItemDto extends PartialType(
  CreateInventoryItemDto,
) {}

export class CreateStockMovementDto {
  @IsUUID('4', { message: 'itemId harus berupa UUID barang yang valid.' })
  itemId: string;

  @IsEnum(MovementType, {
    message:
      'Tipe mutasi harus IN, SERVICE_PART_OUT, DAMAGED_OUT, atau WEEKLY_OPNAME.',
  })
  type: MovementType;

  @Type(() => Number)
  @IsInt({ message: 'Jumlah (quantity) harus berupa bilangan bulat.' })
  quantity: number;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsUUID('4', { message: 'ticketId harus berupa UUID tiket yang valid.' })
  ticketId?: string;
}

export class StockOpnameDto {
  @IsUUID('4', { message: 'itemId harus berupa UUID barang yang valid.' })
  itemId: string;

  @Type(() => Number)
  @IsInt()
  @Min(0, { message: 'Jumlah perhitungan fisik (physicalCount) minimal 0.' })
  physicalCount: number;

  @IsOptional()
  @IsIn([MovementType.WEEKLY_OPNAME, MovementType.DAMAGED_OUT], {
    message: 'Jenis selisih opname harus WEEKLY_OPNAME atau DAMAGED_OUT.',
  })
  discrepancyType?: 'WEEKLY_OPNAME' | 'DAMAGED_OUT';

  @IsOptional()
  @IsString()
  notes?: string;
}

@Injectable()
export class WarehouseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventsGateway: EventsGateway,
    @Optional() private readonly branchesService?: BranchesService,
  ) {}

  private checkAndEmitLowStockAlert(
    enrichedItem: ReturnType<typeof enrichInventoryItem>,
  ) {
    if (enrichedItem.isLowStock) {
      this.eventsGateway.emitNotification({
        event: 'stock.lowAlert',
        title: 'Peringatan Stok Gudang Menipis!',
        message: `Stok "${enrichedItem.name}" (${enrichedItem.sku}) tersisa ${enrichedItem.availableStock} unit — di bawah batas minimum dinamis (${enrichedItem.minStockAlert} unit).`,
        targetRoles: [Role.ADMIN, Role.GUDANG],
        data: enrichedItem,
      });
    }
  }

  // ==========================================
  // SUB-CATEGORY CRUD
  // ==========================================
  findAllSubCategories() {
    return this.prisma.warehouseSubCategory.findMany({
      include: {
        _count: { select: { items: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  async createSubCategory(dto: CreateSubCategoryDto) {
    const existing = await this.prisma.warehouseSubCategory.findUnique({
      where: { name: dto.name.trim() },
    });
    if (existing) {
      throw new ConflictException(
        `Sub-kategori "${dto.name}" sudah terdaftar.`,
      );
    }

    const created = await this.prisma.warehouseSubCategory.create({
      data: {
        name: dto.name.trim(),
        minStockPercent: dto.minStockPercent ?? 10.0,
      },
    });
    this.eventsGateway.emitDataChanged({
      entity: 'warehouse',
      action: 'createSubCategory',
      id: created.id,
    });
    return created;
  }

  async updateSubCategory(id: string, dto: UpdateSubCategoryDto) {
    const existing = await this.prisma.warehouseSubCategory.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(
        `Sub-kategori dengan ID "${id}" tidak ditemukan.`,
      );
    }

    const updated = await this.prisma.warehouseSubCategory.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.minStockPercent !== undefined
          ? { minStockPercent: dto.minStockPercent }
          : {}),
      },
    });
    this.eventsGateway.emitDataChanged({
      entity: 'warehouse',
      action: 'updateSubCategory',
      id: updated.id,
    });
    return updated;
  }

  async removeSubCategory(id: string) {
    const existing = await this.prisma.warehouseSubCategory.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(
        `Sub-kategori dengan ID "${id}" tidak ditemukan.`,
      );
    }
    const deleted = await this.prisma.warehouseSubCategory.delete({
      where: { id },
    });
    this.eventsGateway.emitDataChanged({
      entity: 'warehouse',
      action: 'removeSubCategory',
      id,
    });
    return deleted;
  }

  // ==========================================
  // INVENTORY ITEMS CRUD & DYNAMIC STOCK ALERT
  // ==========================================
  async findAllItems(filters?: {
    category?: ItemCategory;
    subCategoryId?: string;
    lowStockOnly?: boolean;
    search?: string;
    branch?: string;
  }) {
    const where: Prisma.InventoryItemWhereInput = {};

    if (filters?.branch) {
      where.branch = filters.branch;
    }
    if (filters?.category) {
      where.category = filters.category;
    }
    if (filters?.subCategoryId) {
      where.subCategoryId = filters.subCategoryId;
    }
    if (filters?.search) {
      where.OR = [
        { name: { contains: filters.search, mode: 'insensitive' } },
        { sku: { contains: filters.search, mode: 'insensitive' } },
      ];
    }

    const items = await this.prisma.inventoryItem.findMany({
      where,
      include: { subCategory: true },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });

    const enriched = items.map(enrichInventoryItem);
    if (filters?.lowStockOnly) {
      return enriched.filter((item) => item.isLowStock);
    }
    return enriched;
  }

  async findLowStockAlerts(branch?: string) {
    return this.findAllItems({ lowStockOnly: true, branch });
  }

  private assertBranchAccess(
    itemBranch: string,
    currentUser?: AuthenticatedUser,
  ) {
    if (!currentUser) return;
    if (
      currentUser.role !== Role.SUPER_ADMIN &&
      itemBranch !== currentUser.branch
    ) {
      throw new ForbiddenException(
        `Akses ditolak: barang ini milik cabang ${itemBranch}, sedangkan akun Anda bertugas di cabang ${currentUser.branch}.`,
      );
    }
  }

  async findOneItem(id: string) {
    const item = await this.prisma.inventoryItem.findUnique({
      where: { id },
      include: {
        subCategory: true,
        movements: {
          include: {
            user: { select: { id: true, name: true, username: true, role: true } },
            ticket: { select: { id: true, title: true, type: true, status: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
      },
    });

    if (!item) {
      throw new NotFoundException(
        `Barang inventaris dengan ID "${id}" tidak ditemukan.`,
      );
    }

    return enrichInventoryItem(item);
  }

  async createItem(dto: CreateInventoryItemDto, currentUser?: AuthenticatedUser) {
    let targetBranch = currentUser?.branch ?? DEFAULT_BRANCH_CODE;
    if (currentUser?.role === Role.SUPER_ADMIN && dto.branch) {
      targetBranch = this.branchesService
        ? await this.branchesService.assertValidBranchCode(dto.branch)
        : normalizeBranchCode(dto.branch);
    }
    const normalizedSku = dto.sku.trim().toUpperCase();

    const duplicate = await this.prisma.inventoryItem.findUnique({
      where: {
        sku_branch: {
          sku: normalizedSku,
          branch: targetBranch,
        },
      },
    });
    if (duplicate) {
      throw new ConflictException(
        `SKU "${normalizedSku}" sudah terdaftar di cabang ${targetBranch}.`,
      );
    }

    if (dto.subCategoryId) {
      const sub = await this.prisma.warehouseSubCategory.findUnique({
        where: { id: dto.subCategoryId },
      });
      if (!sub) {
        throw new BadRequestException('subCategoryId tidak ditemukan.');
      }
    }

    const initialStock = dto.availableStock ?? 0;

    const created = await this.prisma.$transaction(async (tx) => {
      const item = await tx.inventoryItem.create({
        data: {
          sku: normalizedSku,
          branch: targetBranch,
          name: dto.name.trim(),
          category: dto.category,
          subCategoryId: dto.subCategoryId ?? null,
          availableStock: initialStock,
          installedStock: dto.installedStock ?? 0,
          description: dto.description ?? null,
        },
        include: { subCategory: true },
      });

      if (initialStock > 0) {
        await tx.stockMovement.create({
          data: {
            itemId: item.id,
            type: MovementType.IN,
            quantity: initialStock,
            notes: `Stok awal pendaftaran SKU (${targetBranch})`,
            userId: currentUser?.id ?? null,
          },
        });
      }

      return item;
    });

    const enriched = enrichInventoryItem(created);
    this.checkAndEmitLowStockAlert(enriched);
    this.eventsGateway.emitDataChanged({
      entity: 'warehouse',
      action: 'createItem',
      id: enriched.id,
    });
    return enriched;
  }

  async updateItem(
    id: string,
    dto: UpdateInventoryItemDto,
    currentUser?: AuthenticatedUser,
  ) {
    const existing = await this.prisma.inventoryItem.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(
        `Barang inventaris dengan ID "${id}" tidak ditemukan.`,
      );
    }
    this.assertBranchAccess(existing.branch, currentUser);

    if (dto.sku) {
      const normalizedSku = dto.sku.trim().toUpperCase();
      const dup = await this.prisma.inventoryItem.findFirst({
        where: { sku: normalizedSku, NOT: { id } },
      });
      if (dup) {
        throw new ConflictException(
          `SKU "${normalizedSku}" sudah digunakan barang lain.`,
        );
      }
    }

    const updated = await this.prisma.inventoryItem.update({
      where: { id },
      data: {
        ...(dto.sku !== undefined ? { sku: dto.sku.trim().toUpperCase() } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.subCategoryId !== undefined
          ? { subCategoryId: dto.subCategoryId }
          : {}),
        ...(dto.installedStock !== undefined
          ? { installedStock: dto.installedStock }
          : {}),
        ...(dto.description !== undefined
          ? { description: dto.description }
          : {}),
      },
      include: { subCategory: true },
    });

    const enriched = enrichInventoryItem(updated);
    this.checkAndEmitLowStockAlert(enriched);
    this.eventsGateway.emitDataChanged({
      entity: 'warehouse',
      action: 'updateItem',
      id: enriched.id,
    });
    return enriched;
  }

  async removeItem(id: string, currentUser?: AuthenticatedUser) {
    const existing = await this.prisma.inventoryItem.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(
        `Barang inventaris dengan ID "${id}" tidak ditemukan.`,
      );
    }
    this.assertBranchAccess(existing.branch, currentUser);
    const deleted = await this.prisma.inventoryItem.delete({ where: { id } });
    this.eventsGateway.emitDataChanged({
      entity: 'warehouse',
      action: 'removeItem',
      id,
    });
    return deleted;
  }

  // ==========================================
  // ACID STOCK MOVEMENT & SERVICE DEDUCTION
  // ==========================================
  async executeMovementInTx(
    tx: Prisma.TransactionClient,
    dto: CreateStockMovementDto,
    userId?: string,
    currentUser?: AuthenticatedUser,
  ) {
    const item = await tx.inventoryItem.findUnique({
      where: { id: dto.itemId },
      include: { subCategory: true },
    });

    if (!item) {
      throw new NotFoundException(
        `Barang inventaris dengan ID "${dto.itemId}" tidak ditemukan.`,
      );
    }
    this.assertBranchAccess(item.branch, currentUser);

    let newAvailableStock = item.availableStock;
    let updateLastOpname = false;

    switch (dto.type) {
      case MovementType.IN: {
        if (dto.quantity <= 0) {
          throw new BadRequestException(
            'Jumlah barang masuk (IN) harus lebih dari 0.',
          );
        }
        newAvailableStock = item.availableStock + dto.quantity;
        break;
      }

      case MovementType.SERVICE_PART_OUT: {
        if (dto.quantity <= 0) {
          throw new BadRequestException(
            'Jumlah pemakaian suku cadang (SERVICE_PART_OUT) harus lebih dari 0.',
          );
        }
        if (item.availableStock < dto.quantity) {
          throw new BadRequestException(
            `Stok "${item.name}" tidak mencukupi (tersedia: ${item.availableStock}, diminta: ${dto.quantity}).`,
          );
        }
        newAvailableStock = item.availableStock - dto.quantity;
        break;
      }

      case MovementType.DAMAGED_OUT: {
        if (dto.quantity <= 0) {
          throw new BadRequestException(
            'Jumlah barang rusak (DAMAGED_OUT) harus lebih dari 0.',
          );
        }
        if (item.availableStock < dto.quantity) {
          throw new BadRequestException(
            `Jumlah barang rusak melebihi stok tersedia (${item.availableStock}).`,
          );
        }
        newAvailableStock = item.availableStock - dto.quantity;
        break;
      }

      case MovementType.WEEKLY_OPNAME: {
        if (dto.quantity === 0) {
          throw new BadRequestException(
            'Mutasi WEEKLY_OPNAME membutuhkan nilai selisih bukan 0 (gunakan endpoint /warehouse/opname untuk verifikasi rutin).',
          );
        }
        newAvailableStock = item.availableStock + dto.quantity;
        if (newAvailableStock < 0) {
          throw new BadRequestException(
            'Penyesuaian WEEKLY_OPNAME menyebabkan stok tersedia menjadi negatif.',
          );
        }
        updateLastOpname = true;
        break;
      }
    }

    const updatedItem = await tx.inventoryItem.update({
      where: { id: item.id },
      data: {
        availableStock: newAvailableStock,
        ...(updateLastOpname ? { lastOpnameAt: new Date() } : {}),
      },
      include: { subCategory: true },
    });

    const movement = await tx.stockMovement.create({
      data: {
        itemId: item.id,
        type: dto.type,
        quantity: dto.quantity,
        notes: dto.notes ?? null,
        ticketId: dto.ticketId ?? null,
        userId: userId ?? null,
      },
      include: {
        item: { select: { id: true, sku: true, name: true, category: true } },
        user: { select: { id: true, name: true, username: true, role: true } },
        ticket: { select: { id: true, title: true, status: true } },
      },
    });

    return {
      movement,
      enrichedItem: enrichInventoryItem(updatedItem),
    };
  }

  async createMovement(
    dto: CreateStockMovementDto,
    userId?: string,
    currentUser?: AuthenticatedUser,
  ) {
    const result = await this.prisma.$transaction((tx) =>
      this.executeMovementInTx(tx, dto, userId, currentUser),
    );

    this.checkAndEmitLowStockAlert(result.enrichedItem);
    this.eventsGateway.emitDataChanged({
      entity: 'warehouse',
      action: 'createMovement',
      id: result.enrichedItem.id,
    });

    return {
      movement: result.movement,
      item: result.enrichedItem,
    };
  }

  // ==========================================
  // PERIODIC STOCK OPNAME (Alur PRD 7.3)
  // ==========================================
  async performStockOpname(
    dto: StockOpnameDto,
    userId?: string,
    currentUser?: AuthenticatedUser,
  ) {
    const result = await this.prisma.$transaction(async (tx) => {
      const item = await tx.inventoryItem.findUnique({
        where: { id: dto.itemId },
        include: { subCategory: true },
      });

      if (!item) {
        throw new NotFoundException(
          `Barang inventaris dengan ID "${dto.itemId}" tidak ditemukan.`,
        );
      }
      this.assertBranchAccess(item.branch, currentUser);

      const systemStock = item.availableStock;
      const diff = dto.physicalCount - systemStock;
      const now = new Date();

      // Jika jumlah fisik sama dengan sistem -> update lastOpnameAt saja
      if (diff === 0) {
        const updatedItem = await tx.inventoryItem.update({
          where: { id: item.id },
          data: { lastOpnameAt: now },
          include: { subCategory: true },
        });

        return {
          matched: true,
          previousStock: systemStock,
          physicalCount: dto.physicalCount,
          difference: 0,
          movement: null,
          enrichedItem: enrichInventoryItem(updatedItem),
        };
      }

      // Terdapat selisih -> wajib menentukan WEEKLY_OPNAME atau DAMAGED_OUT
      if (!dto.discrepancyType) {
        throw new BadRequestException(
          `Terdapat selisih stok (${diff > 0 ? `+${diff}` : diff}). Wajib memilih discrepancyType: WEEKLY_OPNAME (hilang/salah hitung) atau DAMAGED_OUT (barang rusak).`,
        );
      }

      if (dto.discrepancyType === MovementType.DAMAGED_OUT && diff > 0) {
        throw new BadRequestException(
          'Selisih surplus (jumlah fisik lebih banyak dari sistem) tidak dapat dicatat sebagai DAMAGED_OUT. Gunakan WEEKLY_OPNAME.',
        );
      }

      const recordedQuantity =
        dto.discrepancyType === MovementType.DAMAGED_OUT
          ? Math.abs(diff)
          : diff;

      const updatedItem = await tx.inventoryItem.update({
        where: { id: item.id },
        data: {
          availableStock: dto.physicalCount,
          lastOpnameAt: now,
        },
        include: { subCategory: true },
      });

      const movement = await tx.stockMovement.create({
        data: {
          itemId: item.id,
          type: dto.discrepancyType,
          quantity: recordedQuantity,
          notes:
            dto.notes ??
            `Stock Opname berkala: fisik ${dto.physicalCount} vs sistem ${systemStock}.`,
          userId: userId ?? null,
        },
      });

      return {
        matched: false,
        previousStock: systemStock,
        physicalCount: dto.physicalCount,
        difference: diff,
        movement,
        enrichedItem: enrichInventoryItem(updatedItem),
      };
    });

    this.checkAndEmitLowStockAlert(result.enrichedItem);
    this.eventsGateway.emitDataChanged({
      entity: 'warehouse',
      action: 'performStockOpname',
      id: result.enrichedItem.id,
    });

    return {
      matched: result.matched,
      previousStock: result.previousStock,
      physicalCount: result.physicalCount,
      difference: result.difference,
      movement: result.movement,
      item: result.enrichedItem,
    };
  }

  findMovements(filters?: {
    month?: number;
    year?: number;
    type?: MovementType;
    itemId?: string;
    branch?: string;
  }) {
    const where: Prisma.StockMovementWhereInput = {};

    if (filters?.branch) {
      where.item = { branch: filters.branch };
    }
    if (filters?.type) {
      where.type = filters.type;
    }
    if (filters?.itemId) {
      where.itemId = filters.itemId;
    }
    if (filters?.month && filters?.year) {
      const startDate = new Date(filters.year, filters.month - 1, 1);
      const endDate = new Date(filters.year, filters.month, 1);
      where.createdAt = { gte: startDate, lt: endDate };
    }

    return this.prisma.stockMovement.findMany({
      where,
      include: {
        item: {
          include: { subCategory: true },
        },
        user: { select: { id: true, name: true, username: true, role: true } },
        ticket: { select: { id: true, title: true, type: true, status: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // ==========================================
  // MONTHLY INVENTORY REPORT (.XLSX & .PDF — FR-05)
  // ==========================================
  async buildMonthlyReportData(month?: number, year?: number, branch?: string) {
    const now = new Date();
    const targetMonth =
      month && month >= 1 && month <= 12 ? month : now.getMonth() + 1;
    const targetYear = year && year >= 2020 ? year : now.getFullYear();

    const startDate = new Date(targetYear, targetMonth - 1, 1);
    const endDate = new Date(targetYear, targetMonth, 1);

    const [items, movements] = await Promise.all([
      this.prisma.inventoryItem.findMany({
        where: branch ? { branch } : undefined,
        include: { subCategory: true },
        orderBy: [{ category: 'asc' }, { sku: 'asc' }],
      }),
      this.prisma.stockMovement.findMany({
        where: {
          createdAt: { gte: startDate, lt: endDate },
          ...(branch ? { item: { branch } } : {}),
        },
        include: {
          item: { select: { id: true, sku: true, name: true, category: true } },
          user: { select: { id: true, name: true, role: true } },
          ticket: { select: { id: true, title: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const itemSummary = items.map((rawItem) => {
      const enriched = enrichInventoryItem(rawItem);
      const itemMoves = movements.filter((m) => m.itemId === rawItem.id);

      const totalIn = itemMoves
        .filter((m) => m.type === MovementType.IN)
        .reduce((acc, m) => acc + m.quantity, 0);

      const totalServiceOut = itemMoves
        .filter((m) => m.type === MovementType.SERVICE_PART_OUT)
        .reduce((acc, m) => acc + m.quantity, 0);

      const totalDamagedOut = itemMoves
        .filter((m) => m.type === MovementType.DAMAGED_OUT)
        .reduce((acc, m) => acc + m.quantity, 0);

      const netOpname = itemMoves
        .filter((m) => m.type === MovementType.WEEKLY_OPNAME)
        .reduce((acc, m) => acc + m.quantity, 0);

      return {
        ...enriched,
        monthlyStats: {
          totalIn,
          totalServiceOut,
          totalDamagedOut,
          netOpname,
        },
      };
    });

    return {
      period: {
        month: targetMonth,
        year: targetYear,
        label: startDate.toLocaleDateString('id-ID', {
          month: 'long',
          year: 'numeric',
        }),
      },
      generatedAt: new Date().toISOString(),
      totals: {
        totalSku: itemSummary.length,
        lowStockCount: itemSummary.filter((i) => i.isLowStock).length,
        movementCount: movements.length,
      },
      items: itemSummary,
      movements,
    };
  }

  async generateMonthlyExcelBuffer(
    month?: number,
    year?: number,
    branch?: string,
  ): Promise<{ buffer: Buffer; filename: string }> {
    const report = await this.buildMonthlyReportData(month, year, branch);
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'VISITIGA MEDIA Backend';
    workbook.created = new Date();

    // Sheet 1: Ringkasan Stok & Mutasi Bulanan
    const summarySheet = workbook.addWorksheet('Ringkasan Stok Gudang');
    summarySheet.columns = [
      { header: 'SKU', key: 'sku', width: 20 },
      { header: 'Nama Barang', key: 'name', width: 36 },
      { header: 'Kategori', key: 'category', width: 20 },
      { header: 'Sub-Kategori', key: 'subCategory', width: 24 },
      { header: 'Stok Gudang', key: 'availableStock', width: 14 },
      { header: 'Unit Terpasang', key: 'installedStock', width: 16 },
      { header: 'Total Aset', key: 'totalStock', width: 14 },
      { header: 'Min. Stock Alert', key: 'minStockAlert', width: 16 },
      { header: 'Status Stok', key: 'stockStatus', width: 16 },
      { header: 'Masuk (IN)', key: 'totalIn', width: 14 },
      { header: 'Keluar Servis', key: 'totalServiceOut', width: 16 },
      { header: 'Barang Rusak', key: 'totalDamagedOut', width: 15 },
      { header: 'Selisih Opname', key: 'netOpname', width: 16 },
      { header: 'Terakhir Opname', key: 'lastOpnameAt', width: 20 },
    ];

    summarySheet.getRow(1).font = { bold: true };

    for (const item of report.items) {
      summarySheet.addRow({
        sku: item.sku,
        name: item.name,
        category: item.category,
        subCategory: item.subCategory?.name ?? '-',
        availableStock: item.availableStock,
        installedStock: item.installedStock,
        totalStock: item.totalStock,
        minStockAlert: item.minStockAlert,
        stockStatus: item.isLowStock ? 'MENIPIS (ALERT)' : 'AMAN',
        totalIn: item.monthlyStats.totalIn,
        totalServiceOut: item.monthlyStats.totalServiceOut,
        totalDamagedOut: item.monthlyStats.totalDamagedOut,
        netOpname: item.monthlyStats.netOpname,
        lastOpnameAt: item.lastOpnameAt
          ? new Date(item.lastOpnameAt).toLocaleString('id-ID')
          : '-',
      });
    }

    // Sheet 2: Riwayat Mutasi Detail
    const moveSheet = workbook.addWorksheet('Riwayat Mutasi Bulanan');
    moveSheet.columns = [
      { header: 'Tanggal & Waktu', key: 'createdAt', width: 22 },
      { header: 'SKU', key: 'sku', width: 20 },
      { header: 'Nama Barang', key: 'itemName', width: 34 },
      { header: 'Tipe Mutasi', key: 'type', width: 20 },
      { header: 'Jumlah', key: 'quantity', width: 12 },
      { header: 'Tiket Terkait', key: 'ticket', width: 30 },
      { header: 'Petugas', key: 'user', width: 22 },
      { header: 'Catatan', key: 'notes', width: 38 },
    ];

    moveSheet.getRow(1).font = { bold: true };

    for (const mv of report.movements) {
      moveSheet.addRow({
        createdAt: new Date(mv.createdAt).toLocaleString('id-ID'),
        sku: mv.item.sku,
        itemName: mv.item.name,
        type: mv.type,
        quantity: mv.quantity,
        ticket: mv.ticket ? mv.ticket.title : '-',
        user: mv.user ? `${mv.user.name} (${mv.user.role})` : 'System',
        notes: mv.notes ?? '-',
      });
    }

    const arrayBuf = await workbook.xlsx.writeBuffer();
    const paddedMonth = String(report.period.month).padStart(2, '0');
    return {
      buffer: Buffer.from(arrayBuf),
      filename: `Laporan-Gudang-VISITIGA-${report.period.year}-${paddedMonth}.xlsx`,
    };
  }

  async generateMonthlyPdfBuffer(
    month?: number,
    year?: number,
    branch?: string,
  ): Promise<{ buffer: Buffer; filename: string }> {
    const report = await this.buildMonthlyReportData(month, year, branch);
    const paddedMonth = String(report.period.month).padStart(2, '0');
    const filename = `Laporan-Gudang-VISITIGA-${report.period.year}-${paddedMonth}.pdf`;

    const buffer = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        layout: 'landscape',
        margin: 36,
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Header Kop Dokumen PDF
      doc
        .fontSize(15)
        .font('Helvetica-Bold')
        .fillColor('#141c27')
        .text('PT VISI TIGA MEDIA — LAPORAN BULANAN INVENTARIS & MUTASI GUDANG');
      doc
        .fontSize(9.5)
        .font('Helvetica')
        .fillColor('#334155')
        .text(
          `Periode: ${report.period.label}   |   Cabang: ${branch ?? 'SEMUA CABANG'}   |   Dicetak: ${new Date(report.generatedAt).toLocaleString('id-ID')}`,
        )
        .text(
          `Ringkasan: Total ${report.totals.totalSku} SKU   ·   Stok Menipis: ${report.totals.lowStockCount}   ·   Total Mutasi: ${report.totals.movementCount}`,
        );
      doc.moveDown(0.5);
      doc
        .moveTo(36, doc.y)
        .lineTo(806, doc.y)
        .lineWidth(1.5)
        .strokeColor('#141c27')
        .stroke();
      doc.moveDown(0.8);

      const drawTableRow = (
        yPos: number,
        cols: Array<{ text: string; width: number; align?: 'left' | 'center' | 'right' }>,
        options?: { isHeader?: boolean; shade?: boolean },
      ) => {
        const rowH = 18;
        const startX = 36;
        if (options?.isHeader) {
          doc.rect(startX, yPos, 770, rowH).fill('#f1f5f9');
        } else if (options?.shade) {
          doc.rect(startX, yPos, 770, rowH).fill('#fafbfd');
        }

        let x = startX;
        doc
          .font(options?.isHeader ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(options?.isHeader ? 8 : 7.5)
          .fillColor('#0f172a');

        for (const col of cols) {
          doc.text(col.text, x + 4, yPos + 5, {
            width: col.width - 8,
            align: col.align ?? 'left',
            ellipsis: true,
            lineBreak: false,
          });
          x += col.width;
        }

        doc
          .rect(startX, yPos, 770, rowH)
          .lineWidth(0.5)
          .strokeColor('#cbd5e1')
          .stroke();

        return yPos + rowH;
      };

      const itemColsMeta = [
        { label: 'SKU', width: 85, align: 'left' as const },
        { label: 'Nama Barang', width: 175, align: 'left' as const },
        { label: 'Kategori', width: 100, align: 'left' as const },
        { label: 'Tersedia', width: 55, align: 'center' as const },
        { label: 'Terpasang', width: 60, align: 'center' as const },
        { label: 'Min Alert', width: 55, align: 'center' as const },
        { label: 'Status', width: 65, align: 'center' as const },
        { label: 'IN', width: 42, align: 'center' as const },
        { label: 'Servis', width: 45, align: 'center' as const },
        { label: 'Rusak', width: 44, align: 'center' as const },
        { label: 'Opname', width: 44, align: 'center' as const },
      ];

      doc
        .fontSize(11)
        .font('Helvetica-Bold')
        .fillColor('#141c27')
        .text('1. Ringkasan Posisi Stok & Peringatan Minimum Dinamis');
      doc.moveDown(0.4);

      let y = drawTableRow(
        doc.y,
        itemColsMeta.map((c) => ({ text: c.label, width: c.width, align: c.align })),
        { isHeader: true },
      );

      report.items.forEach((item, idx) => {
        if (y > 535) {
          doc.addPage({ size: 'A4', layout: 'landscape', margin: 36 });
          y = drawTableRow(
            36,
            itemColsMeta.map((c) => ({ text: c.label, width: c.width, align: c.align })),
            { isHeader: true },
          );
        }
        const statusLabel = item.isLowStock ? 'MENIPIS' : 'AMAN';
        y = drawTableRow(
          y,
          [
            { text: item.sku, width: 85 },
            { text: item.name, width: 175 },
            { text: item.category, width: 100 },
            { text: String(item.availableStock), width: 55, align: 'center' },
            { text: String(item.installedStock), width: 60, align: 'center' },
            { text: String(item.minStockAlert), width: 55, align: 'center' },
            { text: statusLabel, width: 65, align: 'center' },
            { text: `+${item.monthlyStats.totalIn}`, width: 42, align: 'center' },
            { text: `-${item.monthlyStats.totalServiceOut}`, width: 45, align: 'center' },
            { text: `-${item.monthlyStats.totalDamagedOut}`, width: 44, align: 'center' },
            { text: String(item.monthlyStats.netOpname), width: 44, align: 'center' },
          ],
          { shade: idx % 2 === 1 },
        );
      });

      doc.y = y + 18;
      if (doc.y > 490) {
        doc.addPage({ size: 'A4', layout: 'landscape', margin: 36 });
      }

      doc
        .fontSize(11)
        .font('Helvetica-Bold')
        .fillColor('#141c27')
        .text('2. Riwayat Mutasi Barang Masuk & Keluar Periode Ini', 36, doc.y);
      doc.moveDown(0.4);

      const moveColsMeta = [
        { label: 'Tanggal', width: 95, align: 'left' as const },
        { label: 'Tipe Mutasi', width: 105, align: 'left' as const },
        { label: 'Kode & Nama Barang', width: 220, align: 'left' as const },
        { label: 'Qty', width: 45, align: 'center' as const },
        { label: 'Petugas', width: 110, align: 'left' as const },
        { label: 'Catatan', width: 195, align: 'left' as const },
      ];

      if (report.movements.length === 0) {
        doc
          .font('Helvetica')
          .fontSize(9)
          .fillColor('#475569')
          .text('Belum ada catatan mutasi stok pada periode bulan ini.', 36);
      } else {
        let my = drawTableRow(
          doc.y,
          moveColsMeta.map((c) => ({ text: c.label, width: c.width, align: c.align })),
          { isHeader: true },
        );
        report.movements.forEach((mv, idx) => {
          if (my > 535) {
            doc.addPage({ size: 'A4', layout: 'landscape', margin: 36 });
            my = drawTableRow(
              36,
              moveColsMeta.map((c) => ({ text: c.label, width: c.width, align: c.align })),
              { isHeader: true },
            );
          }
          const dt = new Date(mv.createdAt).toLocaleDateString('id-ID');
          const actor = mv.user ? mv.user.name : 'Sistem';
          my = drawTableRow(
            my,
            [
              { text: dt, width: 95 },
              { text: mv.type, width: 105 },
              { text: `${mv.item.sku} — ${mv.item.name}`, width: 220 },
              { text: String(mv.quantity), width: 45, align: 'center' },
              { text: actor, width: 110 },
              { text: mv.notes ?? '-', width: 195 },
            ],
            { shade: idx % 2 === 1 },
          );
        });
      }

      doc.end();
    });

    return { buffer, filename };
  }
}

@Controller('warehouse')
export class WarehouseController {
  constructor(
    private readonly warehouseService: WarehouseService,
    private readonly unitsService: WarehouseUnitsService,
  ) {}

  // Sub-Categories
  @Get('sub-categories')
  @Roles(Role.GUDANG, Role.PIC)
  findAllSubCategories() {
    return this.warehouseService.findAllSubCategories();
  }

  @Post('sub-categories')
  @Roles(Role.GUDANG)
  createSubCategory(@Body() dto: CreateSubCategoryDto) {
    return this.warehouseService.createSubCategory(dto);
  }

  @Patch('sub-categories/:id')
  @Roles(Role.GUDANG)
  updateSubCategory(
    @Param('id') id: string,
    @Body() dto: UpdateSubCategoryDto,
  ) {
    return this.warehouseService.updateSubCategory(id, dto);
  }

  @Delete('sub-categories/:id')
  @Roles(Role.GUDANG)
  removeSubCategory(@Param('id') id: string) {
    return this.warehouseService.removeSubCategory(id);
  }

  // Cross-Branch Read-Only visibility untuk Role GUDANG & SUPER_ADMIN
  private resolveBranchFilter(
    user: AuthenticatedUser,
    requestedBranch?: string,
  ): string | undefined {
    const raw = requestedBranch?.trim();
    if (raw && raw.toUpperCase() === 'ALL') {
      return user.role === Role.SUPER_ADMIN || user.role === Role.GUDANG
        ? undefined
        : user.branch;
    }
    const validBranch = raw ? normalizeBranchCode(raw) || undefined : undefined;
    if (user.role === Role.SUPER_ADMIN || user.role === Role.GUDANG) {
      return validBranch;
    }
    return user.branch;
  }

  // Inventory Items & Dynamic Alerts
  @Get('items')
  @Roles(Role.GUDANG, Role.PIC)
  findAllItems(
    @CurrentUser() user: AuthenticatedUser,
    @Query('category') category?: ItemCategory,
    @Query('subCategoryId') subCategoryId?: string,
    @Query('lowStockOnly') lowStockOnly?: string,
    @Query('search') search?: string,
    @Query('branch') branch?: string,
  ) {
    const validCategory =
      category && Object.values(ItemCategory).includes(category)
        ? category
        : undefined;

    return this.warehouseService.findAllItems({
      category: validCategory,
      subCategoryId,
      lowStockOnly: lowStockOnly === 'true',
      search,
      branch: this.resolveBranchFilter(user, branch),
    });
  }

  @Get('alerts')
  @Roles(Role.GUDANG)
  findLowStockAlerts(
    @CurrentUser() user: AuthenticatedUser,
    @Query('branch') branch?: string,
  ) {
    return this.warehouseService.findLowStockAlerts(
      this.resolveBranchFilter(user, branch),
    );
  }

  @Get('items/:id')
  @Roles(Role.GUDANG, Role.PIC)
  findOneItem(@Param('id') id: string) {
    return this.warehouseService.findOneItem(id);
  }

  @Post('items')
  @Roles(Role.GUDANG)
  createItem(
    @Body() dto: CreateInventoryItemDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.warehouseService.createItem(dto, user);
  }

  @Patch('items/:id')
  @Roles(Role.GUDANG)
  updateItem(
    @Param('id') id: string,
    @Body() dto: UpdateInventoryItemDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.warehouseService.updateItem(id, dto, user);
  }

  @Delete('items/:id')
  @Roles(Role.GUDANG)
  removeItem(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.warehouseService.removeItem(id, user);
  }

  // Stock Movements & Periodic Opname
  @Get('movements')
  @Roles(Role.GUDANG, Role.PIC)
  findMovements(
    @CurrentUser() user: AuthenticatedUser,
    @Query('month') month?: string,
    @Query('year') year?: string,
    @Query('type') type?: MovementType,
    @Query('itemId') itemId?: string,
    @Query('branch') branch?: string,
  ) {
    const validType =
      type && Object.values(MovementType).includes(type) ? type : undefined;

    return this.warehouseService.findMovements({
      month: month ? Number(month) : undefined,
      year: year ? Number(year) : undefined,
      type: validType,
      itemId,
      branch: this.resolveBranchFilter(user, branch),
    });
  }

  @Post('movements')
  @Roles(Role.GUDANG, Role.PIC)
  createMovement(
    @Body() dto: CreateStockMovementDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.warehouseService.createMovement(dto, user.id, user);
  }

  @Post('opname')
  @Roles(Role.GUDANG)
  performStockOpname(
    @Body() dto: StockOpnameDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.warehouseService.performStockOpname(dto, user.id, user);
  }

  // Monthly Reports (.json, .xlsx, .pdf)
  @Get('reports/monthly')
  @Roles(Role.GUDANG)
  getMonthlyReportJson(
    @CurrentUser() user: AuthenticatedUser,
    @Query('month') month?: string,
    @Query('year') year?: string,
    @Query('branch') branch?: string,
  ) {
    return this.warehouseService.buildMonthlyReportData(
      month ? Number(month) : undefined,
      year ? Number(year) : undefined,
      this.resolveBranchFilter(user, branch),
    );
  }

  @Get('reports/monthly/excel')
  @Roles(Role.GUDANG)
  async downloadMonthlyExcel(
    @CurrentUser() user: AuthenticatedUser,
    @Query('month') month: string | undefined,
    @Query('year') year: string | undefined,
    @Query('branch') branch: string | undefined,
    @Res() res: Response,
  ) {
    const { buffer, filename } =
      await this.warehouseService.generateMonthlyExcelBuffer(
        month ? Number(month) : undefined,
        year ? Number(year) : undefined,
        this.resolveBranchFilter(user, branch),
      );

    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': buffer.length,
    });

    res.end(buffer);
  }

  @Get('reports/monthly/pdf')
  @Roles(Role.GUDANG)
  async downloadMonthlyPdf(
    @CurrentUser() user: AuthenticatedUser,
    @Query('month') month: string | undefined,
    @Query('year') year: string | undefined,
    @Query('branch') branch: string | undefined,
    @Res() res: Response,
  ) {
    const { buffer, filename } =
      await this.warehouseService.generateMonthlyPdfBuffer(
        month ? Number(month) : undefined,
        year ? Number(year) : undefined,
        this.resolveBranchFilter(user, branch),
      );

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': buffer.length,
    });

    res.end(buffer);
  }

  // ==========================================
  // SERIALIZED UNITS, HARDCASE PACKING & PROJECT MANIFEST
  // ==========================================
  @Get('units')
  @Roles(Role.GUDANG, Role.PIC)
  findAllUnits(
    @CurrentUser() user: AuthenticatedUser,
    @Query('branch') branch?: string,
    @Query('unitType') unitType?: UnitHardwareType,
    @Query('status') status?: UnitStatus,
    @Query('search') search?: string,
    @Query('itemId') itemId?: string,
    @Query('unpackedOnly') unpackedOnly?: string,
  ) {
    const validType =
      unitType && Object.values(UnitHardwareType).includes(unitType)
        ? unitType
        : undefined;
    const validStatus =
      status && Object.values(UnitStatus).includes(status)
        ? status
        : undefined;

    return this.unitsService.findAllUnits({
      branch: this.resolveBranchFilter(user, branch),
      unitType: validType,
      status: validStatus,
      search,
      itemId,
      unpackedOnly: unpackedOnly === 'true',
    });
  }

  @Get('units/barcode/:barcodeUid')
  @Roles(Role.GUDANG, Role.PIC)
  findUnitByBarcode(@Param('barcodeUid') barcodeUid: string) {
    return this.unitsService.findByBarcode(barcodeUid);
  }

  @Post('units/batch')
  @Roles(Role.GUDANG)
  createUnitsBatch(
    @Body() dto: CreateUnitsBatchDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.unitsService.createUnitsBatch(dto, user);
  }

  @Patch('units/:id')
  @Roles(Role.GUDANG)
  updateSerializedUnit(
    @Param('id') id: string,
    @Body() dto: UpdateSerializedUnitDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.unitsService.updateUnit(id, dto, user);
  }

  @Delete('units/:id')
  @Roles(Role.GUDANG)
  removeSerializedUnit(
    @Param('id') id: string,
    @Query('decrementStock') decrementStock: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.unitsService.removeUnit(
      id,
      user,
      decrementStock === 'true',
    );
  }

  @Post('units/pack')
  @Roles(Role.GUDANG)
  packHardcaseCabinets(
    @Body() dto: PackHardcaseDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.unitsService.packCabinets(dto, user);
  }

  @Post('units/unpack')
  @Roles(Role.GUDANG)
  unpackHardcaseCabinet(
    @Body() dto: UnpackCabinetDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.unitsService.unpackCabinet(dto, user);
  }

  @Post('manifests/outbound')
  @Roles(Role.GUDANG)
  outboundScanToNocSite(
    @Body() dto: OutboundScanDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.unitsService.outboundScanToSite(dto, user);
  }

  @Post('manifests/return')
  @Roles(Role.GUDANG)
  returnScanFromNocSite(
    @Body() dto: ReturnScanDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.unitsService.returnScanFromSite(dto, user);
  }
}

@Module({
  controllers: [WarehouseController],
  providers: [WarehouseService, WarehouseUnitsService],
  exports: [WarehouseService, WarehouseUnitsService],
})
export class WarehouseModule {}
