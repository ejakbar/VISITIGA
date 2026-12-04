import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  Branch,
  Role,
  ServiceOrderStatus,
  TicketStatus,
  TicketType,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
} from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { EventsGateway } from '../events/events.module';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';

export class CreateServiceOrderDto {
  @IsString()
  @IsNotEmpty({ message: 'Nama klien wajib diisi.' })
  clientName: string;

  @IsString()
  @IsNotEmpty({ message: 'Nomor telepon/WhatsApp klien wajib diisi.' })
  clientPhone: string;

  @IsOptional()
  @IsEmail({}, { message: 'Format email klien tidak valid.' })
  clientEmail?: string;

  @IsOptional()
  @IsString()
  companyName?: string;

  @IsString()
  @IsNotEmpty({ message: 'Lokasi videotron klien wajib diisi.' })
  location: string;

  @IsString()
  @IsNotEmpty({ message: 'Deskripsi keluhan/kerusakan wajib diisi.' })
  issueDescription: string;
}

export class ReviewServiceOrderDto {
  @IsIn([ServiceOrderStatus.APPROVED, ServiceOrderStatus.REJECTED], {
    message: 'Keputusan review harus APPROVED atau REJECTED.',
  })
  status: 'APPROVED' | 'REJECTED';

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsPositive({ message: 'Estimasi harga harus bernilai lebih dari 0.' })
  estimatedPrice?: number;

  @IsOptional()
  @IsUUID('4', { message: 'picId harus berupa UUID pengguna PIC yang valid.' })
  picId?: string;

  @IsOptional()
  @IsString()
  ticketTitle?: string;
}

@Injectable()
export class ServiceOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  async createPublicOrder(dto: CreateServiceOrderDto) {
    const order = await this.prisma.serviceOrder.create({
      data: {
        clientName: dto.clientName,
        clientPhone: dto.clientPhone,
        clientEmail: dto.clientEmail ?? null,
        companyName: dto.companyName ?? null,
        location: dto.location,
        issueDescription: dto.issueDescription,
        status: ServiceOrderStatus.PENDING,
      },
    });

    this.eventsGateway.emitNotification({
      event: 'serviceOrder.created',
      title: 'Pengajuan Servis Klien Baru',
      message: `Pengajuan servis baru dari ${order.companyName ?? order.clientName} di ${order.location} menunggu review Admin.`,
      targetRoles: [Role.ADMIN],
      data: order,
    });

    return order;
  }

  async trackOrderPublic(id: string) {
    const order = await this.prisma.serviceOrder.findUnique({
      where: { id },
      select: {
        id: true,
        clientName: true,
        companyName: true,
        location: true,
        issueDescription: true,
        estimatedPrice: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        ticket: {
          select: {
            id: true,
            title: true,
            status: true,
            updatedAt: true,
            pic: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException(
        `Nomor pengajuan servis "${id}" tidak ditemukan.`,
      );
    }

    return order;
  }

  findAll(status?: ServiceOrderStatus) {
    return this.prisma.serviceOrder.findMany({
      where: status ? { status } : undefined,
      include: {
        ticket: {
          include: {
            pic: {
              select: { id: true, name: true, username: true, role: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const order = await this.prisma.serviceOrder.findUnique({
      where: { id },
      include: {
        ticket: {
          include: {
            pic: {
              select: { id: true, name: true, username: true, role: true },
            },
            stockMovements: {
              include: {
                item: true,
              },
            },
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException(
        `Pengajuan servis dengan ID "${id}" tidak ditemukan.`,
      );
    }

    return order;
  }

  async reviewOrder(id: string, dto: ReviewServiceOrderDto) {
    const existing = await this.prisma.serviceOrder.findUnique({
      where: { id },
      include: { ticket: true },
    });

    if (!existing) {
      throw new NotFoundException(
        `Pengajuan servis dengan ID "${id}" tidak ditemukan.`,
      );
    }

    if (existing.status !== ServiceOrderStatus.PENDING) {
      throw new BadRequestException(
        `Pengajuan servis ini sudah diproses sebelumnya dengan status "${existing.status}".`,
      );
    }

    if (dto.status === ServiceOrderStatus.REJECTED) {
      const rejectedOrder = await this.prisma.serviceOrder.update({
        where: { id },
        data: {
          status: ServiceOrderStatus.REJECTED,
        },
      });

      this.eventsGateway.emitNotification({
        event: 'serviceOrder.reviewed',
        title: 'Pengajuan Servis Ditolak',
        message: `Pengajuan servis ${existing.companyName ?? existing.clientName} telah ditolak (REJECTED).`,
        targetRoles: [Role.ADMIN],
        data: rejectedOrder,
      });

      return rejectedOrder;
    }

    // Alur APPROVED: wajib estimatedPrice > 0 & otomatis membuat Ticket CLIENT_SERVICE berstatus OPEN
    if (dto.estimatedPrice === undefined || dto.estimatedPrice <= 0) {
      throw new BadRequestException(
        'Estimasi harga (estimatedPrice) wajib diisi dan lebih dari 0 saat menyetujui (APPROVED) pengajuan servis.',
      );
    }

    let assignedBranch: Branch = Branch.BANDUNG;
    if (dto.picId) {
      const picUser = await this.prisma.user.findUnique({
        where: { id: dto.picId },
      });
      if (!picUser || picUser.role !== Role.PIC) {
        throw new BadRequestException(
          'picId tidak valid atau pengguna tersebut bukan berperan sebagai PIC.',
        );
      }
      assignedBranch = picUser.branch;
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const approvedOrder = await tx.serviceOrder.update({
        where: { id },
        data: {
          status: ServiceOrderStatus.APPROVED,
          estimatedPrice: dto.estimatedPrice,
        },
      });

      const createdTicket = await tx.ticket.create({
        data: {
          title:
            dto.ticketTitle ??
            `Servis Klien: ${existing.companyName ?? existing.clientName} (${existing.location})`,
          description: `[Klien: ${existing.clientName} | Telp: ${existing.clientPhone} | Lokasi: ${existing.location}]\nKeluhan: ${existing.issueDescription}`,
          type: TicketType.CLIENT_SERVICE,
          status: TicketStatus.OPEN,
          serviceOrderId: approvedOrder.id,
          picId: dto.picId ?? null,
          branch: assignedBranch,
        },
        include: {
          pic: {
            select: { id: true, name: true, username: true, role: true },
          },
        },
      });

      return {
        ...approvedOrder,
        ticket: createdTicket,
      };
    });

    this.eventsGateway.emitNotification({
      event: 'serviceOrder.reviewed',
      title: 'Pengajuan Servis Disetujui & Tiket Dibuat',
      message: `Servis ${existing.companyName ?? existing.clientName} di-ACC (Rp ${dto.estimatedPrice.toLocaleString('id-ID')}). Tiket OPEN siap dikerjakan PIC.`,
      targetRoles: [Role.ADMIN, Role.PIC],
      data: result,
    });

    this.eventsGateway.emitNotification({
      event: 'ticket.created',
      title: 'Tiket Servis Klien Baru (OPEN)',
      message: `Tiket "${result.ticket.title}" telah dibuat dan menunggu penanganan PIC.`,
      targetRoles: [Role.PIC, Role.ADMIN],
      data: result.ticket,
    });

    return result;
  }

  async completeOrder(id: string) {
    const existing = await this.prisma.serviceOrder.findUnique({
      where: { id },
      include: { ticket: true },
    });

    if (!existing) {
      throw new NotFoundException(
        `Pengajuan servis dengan ID "${id}" tidak ditemukan.`,
      );
    }

    if (existing.status === ServiceOrderStatus.COMPLETED) {
      throw new BadRequestException(
        'Pengajuan servis ini sudah berstatus COMPLETED.',
      );
    }

    if (existing.status !== ServiceOrderStatus.APPROVED) {
      throw new BadRequestException(
        `Hanya pengajuan servis berstatus APPROVED yang dapat diselesaikan (status saat ini: ${existing.status}).`,
      );
    }

    if (!existing.ticket || existing.ticket.status !== TicketStatus.RESOLVED) {
      throw new BadRequestException(
        'Pengajuan servis belum dapat diubah menjadi COMPLETED karena tiket pengerjaan teknisi belum berstatus RESOLVED.',
      );
    }

    const completed = await this.prisma.serviceOrder.update({
      where: { id },
      data: { status: ServiceOrderStatus.COMPLETED },
      include: { ticket: true },
    });

    this.eventsGateway.emitNotification({
      event: 'serviceOrder.completed',
      title: 'Order Servis Klien Selesai (COMPLETED)',
      message: `Order servis ${completed.companyName ?? completed.clientName} telah resmi ditutup (COMPLETED).`,
      targetRoles: [Role.ADMIN, Role.PIC],
      data: completed,
    });

    return completed;
  }
}

@Controller('service-orders')
export class ServiceOrdersController {
  constructor(private readonly serviceOrdersService: ServiceOrdersService) {}

  @Public()
  @Throttle({ default: { limit: 3, ttl: 600_000 } })
  @Post()
  createPublicOrder(@Body() dto: CreateServiceOrderDto) {
    return this.serviceOrdersService.createPublicOrder(dto);
  }

  @Public()
  @Get('track/:id')
  trackOrderPublic(@Param('id') id: string) {
    return this.serviceOrdersService.trackOrderPublic(id);
  }

  @Get()
  @Roles(Role.ADMIN, Role.PIC)
  findAll(@Query('status') status?: ServiceOrderStatus) {
    const validStatus =
      status && Object.values(ServiceOrderStatus).includes(status)
        ? status
        : undefined;
    return this.serviceOrdersService.findAll(validStatus);
  }

  @Get(':id')
  @Roles(Role.ADMIN, Role.PIC)
  findOne(@Param('id') id: string) {
    return this.serviceOrdersService.findOne(id);
  }

  @Patch(':id/review')
  @Roles(Role.ADMIN)
  reviewOrder(@Param('id') id: string, @Body() dto: ReviewServiceOrderDto) {
    return this.serviceOrdersService.reviewOrder(id, dto);
  }

  @Patch(':id/complete')
  @Roles(Role.ADMIN)
  completeOrder(@Param('id') id: string) {
    return this.serviceOrdersService.completeOrder(id);
  }
}

@Module({
  controllers: [ServiceOrdersController],
  providers: [ServiceOrdersService],
  exports: [ServiceOrdersService],
})
export class ServiceOrdersModule {}
