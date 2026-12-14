import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  MovementType,
  Prisma,
  Role,
  SiteStatus,
  TicketStatus,
  TicketType,
  VerificationStatus,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { EventsGateway } from '../events/events.module';
import { NocModule, NocService } from '../noc/noc.module';
import { WarehouseModule, WarehouseService } from '../warehouse/warehouse.module';
import { Roles } from '../common/decorators/roles.decorator';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../common/decorators/current-user.decorator';
import {
  assertValidUploadedImageFile,
  buildUploadedPhotoPath,
  createPhotoMulterOptions,
} from '../common/utils/multer-photo.config';

const VALID_PHOTO_EXT_REGEX = /\.(jpg|jpeg|png)(\?.*)?$/i;

function assertValidMandatoryPhoto(
  photoUrl: string | undefined | null,
  fieldLabel: string,
): string {
  const trimmed = photoUrl?.trim();
  if (!trimmed) {
    throw new BadRequestException(
      `Perubahan status tiket ditolak: ${fieldLabel} wajib dilampirkan (.jpg, .jpeg, atau .png maks 5MB).`,
    );
  }

  if (!VALID_PHOTO_EXT_REGEX.test(trimmed)) {
    throw new BadRequestException(
      `${fieldLabel} tidak valid. Hanya menerima URL/berkas foto berformat .jpg, .jpeg, atau .png.`,
    );
  }

  return trimmed;
}

export class CreateNocTicketDto {
  @IsString()
  @IsNotEmpty({ message: 'Judul gangguan tiket wajib diisi.' })
  title: string;

  @IsString()
  @IsNotEmpty({ message: 'Deskripsi gangguan wajib diisi.' })
  description: string;

  @IsUUID('4', { message: 'siteId titik videotron NOC wajib valid.' })
  siteId: string;

  @IsOptional()
  @IsUUID('4', { message: 'picId harus berupa UUID pengguna PIC.' })
  picId?: string;
}

export class StartTicketDto {
  @IsOptional()
  @IsUUID('4')
  picId?: string;
}

export class ResolveTicketDto {
  @IsOptional()
  @IsString()
  resolutionNotes?: string;
}

export class UpdateTicketStatusDto {
  @IsEnum(TicketStatus, {
    message: 'Status tiket harus OPEN, IN_PROGRESS, atau RESOLVED.',
  })
  status: TicketStatus;

  @IsOptional()
  @IsUUID('4')
  picId?: string;
}

export class AssignTicketPicDto {
  @IsUUID('4', { message: 'picId wajib berupa UUID pengguna PIC.' })
  picId: string;
}

export class ReportTicketSparepartDto {
  @IsUUID('4', { message: 'itemId suku cadang wajib berupa UUID valid.' })
  itemId: string;

  @Type(() => Number)
  @IsInt()
  @IsPositive({ message: 'Jumlah pemakaian suku cadang harus lebih dari 0.' })
  quantity: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class AdjustTicketSparepartDto {
  @Type(() => Number)
  @IsInt()
  @Min(0, { message: 'Jumlah suku cadang tidak boleh negatif.' })
  quantity: number;
}

export class VerifyTicketDto {
  @IsIn([VerificationStatus.VERIFIED, VerificationStatus.NEEDS_REVISION], {
    message: 'Status verifikasi harus VERIFIED atau NEEDS_REVISION.',
  })
  verificationStatus: 'VERIFIED' | 'NEEDS_REVISION';

  @IsOptional()
  @IsString()
  verificationNotes?: string;
}

const TICKET_DETAIL_INCLUDE = {
  site: true,
  serviceOrder: true,
  pic: {
    select: { id: true, name: true, username: true, role: true, branch: true },
  },
  verifiedBy: {
    select: { id: true, name: true, username: true, role: true },
  },
  stockMovements: {
    include: {
      item: {
        select: { id: true, sku: true, name: true, category: true },
      },
      user: {
        select: { id: true, name: true, username: true, role: true },
      },
    },
    orderBy: { createdAt: 'desc' as const },
  },
} satisfies Prisma.TicketInclude;

@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly warehouseService: WarehouseService,
    private readonly nocService: NocService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  private sanitizeTicketResponse<
    T extends {
      picId: string | null;
      status: TicketStatus;
      site?: {
        rustdeskId: string | null;
        rustdeskPassword?: string | null;
      } | null;
    },
  >(ticket: T, currentUser?: AuthenticatedUser): T {
    if (!ticket.site) return ticket;
    const isAdmin =
      currentUser?.role === Role.ADMIN ||
      currentUser?.role === Role.SUPER_ADMIN;
    const isActivePicOwner =
      currentUser?.role === Role.PIC &&
      ticket.picId === currentUser.id &&
      ticket.status === TicketStatus.IN_PROGRESS;
    const canReveal = Boolean(isAdmin || isActivePicOwner);

    return {
      ...ticket,
      site: {
        ...ticket.site,
        rustdeskId: this.nocService.decryptRustdeskForTicket(
          ticket.site.rustdeskId,
          canReveal,
        ),
        ...(ticket.site.rustdeskPassword !== undefined
          ? {
              rustdeskPassword: this.nocService.decryptRustdeskForTicket(
                ticket.site.rustdeskPassword,
                canReveal,
              ),
            }
          : {}),
      },
    };
  }

  async findAll(
    filters?: {
      type?: TicketType;
      status?: TicketStatus;
      picId?: string;
      siteId?: string;
    },
    currentUser?: AuthenticatedUser,
  ) {
    const where: Prisma.TicketWhereInput = {};
    if (filters?.type) where.type = filters.type;
    if (filters?.status) where.status = filters.status;
    if (filters?.picId) where.picId = filters.picId;
    if (filters?.siteId) where.siteId = filters.siteId;

    if (currentUser?.role === Role.PIC) {
      where.picId = currentUser.id;
    }

    const tickets = await this.prisma.ticket.findMany({
      where,
      include: TICKET_DETAIL_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    return tickets.map((t) => this.sanitizeTicketResponse(t, currentUser));
  }

  async findOne(id: string, currentUser?: AuthenticatedUser) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id },
      include: TICKET_DETAIL_INCLUDE,
    });

    if (!ticket) {
      throw new NotFoundException(`Tiket dengan ID "${id}" tidak ditemukan.`);
    }

    if (currentUser?.role === Role.PIC && ticket.picId !== currentUser.id) {
      throw new ForbiddenException(
        'Anda tidak memiliki akses ke tiket milik PIC lain.',
      );
    }

    return this.sanitizeTicketResponse(ticket, currentUser);
  }

  private assertPicFieldOnly(currentUser?: AuthenticatedUser) {
    if (!currentUser || currentUser.role !== Role.PIC) {
      throw new ForbiddenException(
        'Form pengerjaan & pembuatan tiket lapangan hanya dapat diisi oleh PIC. Sisi Admin hanya melakukan verifikasi kegiatan PIC.',
      );
    }
  }

  // Alur PRD 7.2: Pembuatan tiket gangguan NOC Internal WAJIB menyertakan problemPhotoUrl -> langsung IN_PROGRESS & site NEEDS_ATTENTION
  async createNocTicket(
    dto: CreateNocTicketDto,
    currentUser: AuthenticatedUser,
    uploadedFile?: Express.Multer.File,
  ) {
    this.assertPicFieldOnly(currentUser);
    const resolvedPhoto = uploadedFile
      ? buildUploadedPhotoPath(uploadedFile.filename, 'tickets')
      : undefined;

    const validProblemPhoto = assertValidMandatoryPhoto(
      resolvedPhoto,
      'Foto bukti masalah (photo)',
    );

    const site = await this.prisma.videotronSite.findUnique({
      where: { id: dto.siteId },
    });
    if (!site) {
      throw new NotFoundException(
        `Titik videotron dengan ID "${dto.siteId}" tidak ditemukan.`,
      );
    }

    const assignedPicId =
      dto.picId ?? (currentUser.role === Role.PIC ? currentUser.id : null);
    let ticketBranch: string = currentUser.branch;

    if (assignedPicId) {
      const picUser = await this.prisma.user.findUnique({
        where: { id: assignedPicId },
      });
      if (!picUser) {
        throw new BadRequestException('Pengguna PIC tidak ditemukan.');
      }
      ticketBranch = picUser.branch;
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const updatedSite = await tx.videotronSite.update({
        where: { id: site.id },
        data: { status: SiteStatus.NEEDS_ATTENTION },
      });

      const createdTicket = await tx.ticket.create({
        data: {
          title: dto.title.trim(),
          description: dto.description.trim(),
          type: TicketType.NOC_INTERNAL,
          status: TicketStatus.IN_PROGRESS,
          problemPhotoUrl: validProblemPhoto,
          siteId: site.id,
          picId: assignedPicId,
          branch: ticketBranch,
        },
        include: TICKET_DETAIL_INCLUDE,
      });

      return { createdTicket, updatedSite };
    });

    this.eventsGateway.emitNotification({
      event: 'ticket.created',
      title: `Tiket Gangguan NOC Dibuka: ${site.name}`,
      message: `Tiket "${result.createdTicket.title}" berstatus IN_PROGRESS dengan lampiran foto masalah.`,
      targetRoles: [Role.ADMIN, Role.PIC],
      data: result.createdTicket,
    });

    if (site.status !== SiteStatus.NEEDS_ATTENTION) {
      this.eventsGateway.emitNotification({
        event: 'site.statusChanged',
        title: `ALERT NOC: ${site.name} -> NEEDS_ATTENTION`,
        message: `Status peta titik "${site.name}" berubah menjadi MERAH (NEEDS_ATTENTION).`,
        targetRoles: [Role.ADMIN, Role.PIC],
        data: result.updatedSite,
      });
    }

    return this.sanitizeTicketResponse(result.createdTicket, currentUser);
  }

  async assignPic(
    id: string,
    dto: AssignTicketPicDto,
    currentUser?: AuthenticatedUser,
  ) {
    await this.findOne(id, currentUser);
    const pic = await this.prisma.user.findUnique({
      where: { id: dto.picId },
    });
    if (!pic || pic.role !== Role.PIC) {
      throw new BadRequestException(
        'Pengguna yang ditugaskan harus terdaftar dengan peran PIC.',
      );
    }

    const updated = await this.prisma.ticket.update({
      where: { id },
      data: { picId: dto.picId, branch: pic.branch },
      include: TICKET_DETAIL_INCLUDE,
    });
    return this.sanitizeTicketResponse(updated, currentUser);
  }

  // FR-09: Transisi ke IN_PROGRESS WAJIB memiliki problemPhotoUrl
  async startTicket(
    id: string,
    dto: StartTicketDto,
    currentUser: AuthenticatedUser,
    uploadedFile?: Express.Multer.File,
  ) {
    this.assertPicFieldOnly(currentUser);
    const existing = await this.findOne(id, currentUser);

    if (existing.status === TicketStatus.RESOLVED) {
      throw new BadRequestException(
        'Tiket sudah berstatus RESOLVED dan tidak dapat dibuka kembali.',
      );
    }

    const candidatePhoto = uploadedFile
      ? buildUploadedPhotoPath(uploadedFile.filename, 'tickets')
      : existing.problemPhotoUrl;

    const validProblemPhoto = assertValidMandatoryPhoto(
      candidatePhoto,
      'Foto bukti masalah (photo)',
    );

    const assignedPicId =
      dto.picId ??
      existing.picId ??
      (currentUser.role === Role.PIC ? currentUser.id : null);

    const updated = await this.prisma.$transaction(async (tx) => {
      if (existing.siteId) {
        await tx.videotronSite.update({
          where: { id: existing.siteId },
          data: { status: SiteStatus.NEEDS_ATTENTION },
        });
      }

      return tx.ticket.update({
        where: { id },
        data: {
          status: TicketStatus.IN_PROGRESS,
          problemPhotoUrl: validProblemPhoto,
          picId: assignedPicId,
        },
        include: TICKET_DETAIL_INCLUDE,
      });
    });

    this.eventsGateway.emitNotification({
      event: 'ticket.inProgress',
      title: 'Tiket Sedang Dikerjakan (IN_PROGRESS)',
      message: `Tiket "${updated.title}" mulai dikerjakan oleh teknisi beserta bukti foto masalah.`,
      targetRoles: [Role.ADMIN, Role.PIC],
      data: updated,
    });

    return this.sanitizeTicketResponse(updated, currentUser);
  }

  // FR-03: Pemotongan stok permanen SERVICE_PART_OUT saat PIC melaporkan pemakaian suku cadang
  async reportSparepartUsage(
    ticketId: string,
    dto: ReportTicketSparepartDto,
    currentUser: AuthenticatedUser,
  ) {
    this.assertPicFieldOnly(currentUser);
    const existing = await this.findOne(ticketId, currentUser);

    if (existing.status !== TicketStatus.IN_PROGRESS) {
      throw new BadRequestException(
        `Pemakaian suku cadang hanya dapat dilaporkan pada tiket berstatus IN_PROGRESS (status saat ini: ${existing.status}). Pastikan foto bukti masalah telah diunggah.`,
      );
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const item = await tx.inventoryItem.findUnique({
        where: { id: dto.itemId },
      });
      if (!item) {
        throw new NotFoundException(
          `Barang inventaris dengan ID "${dto.itemId}" tidak ditemukan.`,
        );
      }
      if (
        currentUser.role === Role.PIC &&
        item.branch !== currentUser.branch
      ) {
        throw new BadRequestException(
          `Stok "${item.name}" berada di cabang ${item.branch}. Anda hanya dapat mengambil stok dari cabang ${currentUser.branch}.`,
        );
      }
      if (item.availableStock < dto.quantity) {
        throw new BadRequestException(
          `Stok "${item.name}" tidak mencukupi (tersedia: ${item.availableStock}, diminta: ${dto.quantity}).`,
        );
      }

      const updatedItem = await tx.inventoryItem.update({
        where: { id: item.id },
        data: { availableStock: item.availableStock - dto.quantity },
      });

      const existingMoves = await tx.stockMovement.findMany({
        where: {
          ticketId,
          itemId: dto.itemId,
          type: MovementType.SERVICE_PART_OUT,
        },
        orderBy: { createdAt: 'asc' },
      });

      let movement;
      if (existingMoves.length > 0) {
        const primaryMove = existingMoves[0];
        const existingTotal = existingMoves.reduce(
          (sum, m) => sum + m.quantity,
          0,
        );
        movement = await tx.stockMovement.update({
          where: { id: primaryMove.id },
          data: {
            quantity: existingTotal + dto.quantity,
            userId: currentUser.id,
            notes:
              dto.notes ??
              primaryMove.notes ??
              `Pemakaian suku cadang untuk tiket: ${existing.title}`,
          },
        });
        if (existingMoves.length > 1) {
          await tx.stockMovement.deleteMany({
            where: { id: { in: existingMoves.slice(1).map((m) => m.id) } },
          });
        }
      } else {
        movement = await tx.stockMovement.create({
          data: {
            itemId: dto.itemId,
            type: MovementType.SERVICE_PART_OUT,
            quantity: dto.quantity,
            ticketId,
            userId: currentUser.id,
            notes:
              dto.notes ??
              `Pemakaian suku cadang untuk tiket: ${existing.title}`,
          },
        });
      }

      return { movement, item: updatedItem };
    });

    const refreshedTicket = await this.findOne(ticketId, currentUser);
    this.eventsGateway.emitDataChanged({
      entity: 'ticket',
      action: 'sparepartReported',
      id: ticketId,
    });

    return {
      movement: result.movement,
      inventoryItem: result.item,
      ticket: refreshedTicket,
    };
  }

  async adjustSparepartUsage(
    ticketId: string,
    itemId: string,
    newQuantity: number,
    currentUser: AuthenticatedUser,
  ) {
    this.assertPicFieldOnly(currentUser);
    const existing = await this.findOne(ticketId, currentUser);

    if (existing.status !== TicketStatus.IN_PROGRESS) {
      throw new BadRequestException(
        `Perubahan suku cadang hanya dapat dilakukan pada tiket berstatus IN_PROGRESS (status saat ini: ${existing.status}).`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      const item = await tx.inventoryItem.findUnique({
        where: { id: itemId },
      });
      if (!item) {
        throw new NotFoundException(
          `Barang inventaris dengan ID "${itemId}" tidak ditemukan.`,
        );
      }
      if (
        currentUser.role === Role.PIC &&
        item.branch !== currentUser.branch
      ) {
        throw new BadRequestException(
          `Stok "${item.name}" berada di cabang ${item.branch}. Anda hanya dapat mengubah stok dari cabang ${currentUser.branch}.`,
        );
      }

      const existingMoves = await tx.stockMovement.findMany({
        where: {
          ticketId,
          itemId,
          type: MovementType.SERVICE_PART_OUT,
        },
        orderBy: { createdAt: 'asc' },
      });

      const currentTotal = existingMoves.reduce(
        (sum, m) => sum + m.quantity,
        0,
      );
      const diff = newQuantity - currentTotal;

      if (diff === 0) return;

      if (diff > 0 && item.availableStock < diff) {
        throw new BadRequestException(
          `Stok "${item.name}" tidak mencukupi (tersedia: ${item.availableStock}, tambahan diminta: ${diff}).`,
        );
      }

      await tx.inventoryItem.update({
        where: { id: item.id },
        data: { availableStock: item.availableStock - diff },
      });

      if (newQuantity === 0) {
        if (existingMoves.length > 0) {
          await tx.stockMovement.deleteMany({
            where: { id: { in: existingMoves.map((m) => m.id) } },
          });
        }
      } else if (existingMoves.length > 0) {
        await tx.stockMovement.update({
          where: { id: existingMoves[0].id },
          data: {
            quantity: newQuantity,
            userId: currentUser.id,
          },
        });
        if (existingMoves.length > 1) {
          await tx.stockMovement.deleteMany({
            where: { id: { in: existingMoves.slice(1).map((m) => m.id) } },
          });
        }
      } else {
        await tx.stockMovement.create({
          data: {
            itemId,
            type: MovementType.SERVICE_PART_OUT,
            quantity: newQuantity,
            ticketId,
            userId: currentUser.id,
            notes: `Pemakaian suku cadang untuk tiket: ${existing.title}`,
          },
        });
      }
    });

    const refreshedTicket = await this.findOne(ticketId, currentUser);
    this.eventsGateway.emitDataChanged({
      entity: 'ticket',
      action: 'sparepartAdjusted',
      id: ticketId,
    });
    return { ticket: refreshedTicket };
  }

  // FR-10: Transisi ke RESOLVED WAJIB menyertakan resolvedPhotoUrl & memulihkan VideotronSite ke NORMAL
  async resolveTicket(
    id: string,
    dto: ResolveTicketDto,
    uploadedFile?: Express.Multer.File,
    currentUser?: AuthenticatedUser,
  ) {
    this.assertPicFieldOnly(currentUser);
    const existing = await this.findOne(id, currentUser);

    if (existing.status === TicketStatus.RESOLVED) {
      throw new BadRequestException('Tiket ini sudah berstatus RESOLVED.');
    }

    if (!existing.problemPhotoUrl) {
      throw new BadRequestException(
        'Tiket tidak dapat ditutup (RESOLVED) karena belum memiliki foto bukti masalah (problemPhotoUrl). Ubah tiket ke IN_PROGRESS terlebih dahulu.',
      );
    }

    const candidateResolvedPhoto = uploadedFile
      ? buildUploadedPhotoPath(uploadedFile.filename, 'tickets')
      : undefined;

    const validResolvedPhoto = assertValidMandatoryPhoto(
      candidateResolvedPhoto,
      'Foto bukti pemulihan (photo)',
    );

    const updatedDescription = dto.resolutionNotes
      ? `${existing.description}\n\n[Catatan Pemulihan]: ${dto.resolutionNotes.trim()}`
      : existing.description;

    const result = await this.prisma.$transaction(async (tx) => {
      const resolvedTicket = await tx.ticket.update({
        where: { id },
        data: {
          status: TicketStatus.RESOLVED,
          resolvedPhotoUrl: validResolvedPhoto,
          description: updatedDescription,
          verificationStatus: VerificationStatus.PENDING,
          verifiedById: null,
          verifiedAt: null,
        },
        include: TICKET_DETAIL_INCLUDE,
      });

      let siteRestored = false;
      let restoredSite = null;

      if (
        existing.type === TicketType.NOC_INTERNAL &&
        existing.siteId
      ) {
        const remainingActiveTickets = await tx.ticket.count({
          where: {
            siteId: existing.siteId,
            status: { in: [TicketStatus.OPEN, TicketStatus.IN_PROGRESS] },
          },
        });

        if (remainingActiveTickets === 0) {
          restoredSite = await tx.videotronSite.update({
            where: { id: existing.siteId },
            data: { status: SiteStatus.NORMAL },
          });
          siteRestored = true;
        }
      }

      // Refresh relasi site terbaru pada objek tiket jika baru dipulihkan
      const finalTicket = siteRestored
        ? await tx.ticket.findUniqueOrThrow({
            where: { id },
            include: TICKET_DETAIL_INCLUDE,
          })
        : resolvedTicket;

      return { finalTicket, siteRestored, restoredSite };
    });

    this.eventsGateway.emitNotification({
      event: 'ticket.resolved',
      title: 'Tiket Selesai Dipulihkan (RESOLVED)',
      message:
        existing.type === TicketType.CLIENT_SERVICE
          ? `Tiket servis klien "${result.finalTicket.title}" telah RESOLVED dengan bukti foto pemulihan. Admin dapat mengubah Service Order ke COMPLETED.`
          : `Tiket NOC "${result.finalTicket.title}" telah RESOLVED dengan bukti foto pemulihan.`,
      targetRoles: [Role.ADMIN, Role.PIC],
      data: result.finalTicket,
    });

    if (result.siteRestored && result.restoredSite) {
      this.eventsGateway.emitNotification({
        event: 'site.statusChanged',
        title: `NOC Pulih: ${result.restoredSite.name} -> NORMAL`,
        message: `Seluruh gangguan pada "${result.restoredSite.name}" telah teratasi. Status peta kembali HIJAU (NORMAL).`,
        targetRoles: [Role.ADMIN, Role.PIC],
        data: result.restoredSite,
      });
    }

    return this.sanitizeTicketResponse(result.finalTicket, currentUser);
  }

  // Endpoint unifikasi status yang tetap menegakkan aturan foto wajib tanpa celah
  async transitionStatus(
    id: string,
    dto: UpdateTicketStatusDto,
    currentUser: AuthenticatedUser,
    uploadedFile?: Express.Multer.File,
  ) {
    if (dto.status === TicketStatus.IN_PROGRESS) {
      return this.startTicket(
        id,
        { picId: dto.picId },
        currentUser,
        uploadedFile,
      );
    }

    if (dto.status === TicketStatus.RESOLVED) {
      return this.resolveTicket(
        id,
        {},
        uploadedFile,
        currentUser,
      );
    }

    throw new BadRequestException(
      'Transisi manual ke status OPEN tidak diizinkan.',
    );
  }

  async verifyTicket(
    id: string,
    dto: VerifyTicketDto,
    currentUser: AuthenticatedUser,
  ) {
    if (
      currentUser.role !== Role.ADMIN &&
      currentUser.role !== Role.SUPER_ADMIN
    ) {
      throw new ForbiddenException(
        'Hanya Admin atau Super Admin yang dapat memverifikasi kegiatan PIC.',
      );
    }

    const existing = await this.findOne(id, currentUser);

    if (existing.status === TicketStatus.OPEN && !existing.problemPhotoUrl) {
      throw new BadRequestException(
        'Tiket belum dikerjakan oleh PIC (status masih OPEN). Tunggu PIC mengunggah bukti pengerjaan sebelum verifikasi.',
      );
    }

    const cleanNotes = dto.verificationNotes?.trim() || null;
    if (
      dto.verificationStatus === VerificationStatus.NEEDS_REVISION &&
      !cleanNotes
    ) {
      throw new BadRequestException(
        'Catatan verifikasi wajib diisi jika kegiatan PIC dinilai Belum Sesuai.',
      );
    }

    const shouldReopen =
      dto.verificationStatus === VerificationStatus.NEEDS_REVISION &&
      existing.status === TicketStatus.RESOLVED;

    const updated = await this.prisma.$transaction(async (tx) => {
      if (
        shouldReopen &&
        existing.type === TicketType.NOC_INTERNAL &&
        existing.siteId
      ) {
        await tx.videotronSite.update({
          where: { id: existing.siteId },
          data: { status: SiteStatus.NEEDS_ATTENTION },
        });
      }

      return tx.ticket.update({
        where: { id },
        data: {
          verificationStatus: dto.verificationStatus,
          verificationNotes: cleanNotes,
          verifiedById: currentUser.id,
          verifiedAt: new Date(),
          ...(shouldReopen ? { status: TicketStatus.IN_PROGRESS } : {}),
        },
        include: TICKET_DETAIL_INCLUDE,
      });
    });

    this.eventsGateway.emitNotification({
      event: 'ticket.verified',
      title:
        dto.verificationStatus === VerificationStatus.VERIFIED
          ? `Kegiatan Tiket Terverifikasi Sesuai`
          : `Kegiatan Tiket Perlu Revisi PIC`,
      message:
        dto.verificationStatus === VerificationStatus.VERIFIED
          ? `Admin (${currentUser.name}) menyatakan kegiatan pada tiket "${updated.title}" sudah sesuai.`
          : `Admin (${currentUser.name}) menyatakan kegiatan pada tiket "${updated.title}" belum sesuai: ${cleanNotes}`,
      targetRoles: [Role.ADMIN, Role.PIC],
      data: updated,
    });

    return this.sanitizeTicketResponse(updated, currentUser);
  }
}

@Controller('tickets')
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Get()
  @Roles(Role.ADMIN, Role.PIC, Role.GUDANG)
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query('type') type?: TicketType,
    @Query('status') status?: TicketStatus,
    @Query('picId') picId?: string,
    @Query('siteId') siteId?: string,
  ) {
    const validType =
      type && Object.values(TicketType).includes(type) ? type : undefined;
    const validStatus =
      status && Object.values(TicketStatus).includes(status)
        ? status
        : undefined;

    return this.ticketsService.findAll(
      {
        type: validType,
        status: validStatus,
        picId,
        siteId,
      },
      user,
    );
  }

  @Get(':id')
  @Roles(Role.ADMIN, Role.PIC, Role.GUDANG)
  findOne(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.ticketsService.findOne(id, user);
  }

  @Post()
  @Roles(Role.PIC)
  @UseInterceptors(FileInterceptor('photo', createPhotoMulterOptions('tickets')))
  async createNocTicket(
    @Body() dto: CreateNocTicketDto,
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    await assertValidUploadedImageFile(file);
    return this.ticketsService.createNocTicket(dto, user, file);
  }

  @Patch(':id/assign')
  @Roles(Role.ADMIN)
  assignPic(
    @Param('id') id: string,
    @Body() dto: AssignTicketPicDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ticketsService.assignPic(id, dto, user);
  }

  @Patch(':id/start')
  @Roles(Role.PIC)
  @UseInterceptors(FileInterceptor('photo', createPhotoMulterOptions('tickets')))
  async startTicket(
    @Param('id') id: string,
    @Body() dto: StartTicketDto,
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    await assertValidUploadedImageFile(file);
    return this.ticketsService.startTicket(id, dto, user, file);
  }

  @Post(':id/spareparts')
  @Roles(Role.PIC)
  reportSparepartUsage(
    @Param('id') id: string,
    @Body() dto: ReportTicketSparepartDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ticketsService.reportSparepartUsage(id, dto, user);
  }

  @Patch(':id/spareparts/:itemId')
  @Roles(Role.PIC)
  adjustSparepartUsage(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() dto: AdjustTicketSparepartDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ticketsService.adjustSparepartUsage(
      id,
      itemId,
      dto.quantity,
      user,
    );
  }

  @Patch(':id/resolve')
  @Roles(Role.PIC)
  @UseInterceptors(FileInterceptor('photo', createPhotoMulterOptions('tickets')))
  async resolveTicket(
    @Param('id') id: string,
    @Body() dto: ResolveTicketDto,
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    await assertValidUploadedImageFile(file);
    return this.ticketsService.resolveTicket(id, dto, file, user);
  }

  @Patch(':id/status')
  @Roles(Role.PIC)
  @UseInterceptors(FileInterceptor('photo', createPhotoMulterOptions('tickets')))
  async transitionStatus(
    @Param('id') id: string,
    @Body() dto: UpdateTicketStatusDto,
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    await assertValidUploadedImageFile(file);
    return this.ticketsService.transitionStatus(id, dto, user, file);
  }

  @Patch(':id/verify')
  @Roles(Role.ADMIN)
  verifyTicket(
    @Param('id') id: string,
    @Body() dto: VerifyTicketDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ticketsService.verifyTicket(id, dto, user);
  }
}

@Module({
  imports: [WarehouseModule, NocModule],
  controllers: [TicketsController],
  providers: [TicketsService],
  exports: [TicketsService],
})
export class TicketsModule {}
