import { Test, TestingModule } from '@nestjs/testing';
import {
  MovementType,
  ServiceOrderStatus,
  SiteStatus,
  TicketStatus,
  TicketType,
  VerificationStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  normalizeReportCategory,
  ReportsService,
  resolveReportPeriod,
} from './reports.module';

describe('ReportsService (Admin & Super Admin Monthly Reports)', () => {
  let service: ReportsService;
  let prismaMock: {
    serviceOrder: { findMany: jest.Mock };
    ticket: { findMany: jest.Mock };
    stockMovement: { findMany: jest.Mock };
    videotronSite: { findMany: jest.Mock };
    branchOffice: { findMany: jest.Mock };
  };

  beforeEach(async () => {
    prismaMock = {
      serviceOrder: { findMany: jest.fn() },
      ticket: { findMany: jest.fn() },
      stockMovement: { findMany: jest.fn() },
      videotronSite: { findMany: jest.fn() },
      branchOffice: { findMany: jest.fn() },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReportsService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<ReportsService>(ReportsService);
  });

  it('resolves period boundaries accurately', () => {
    const p = resolveReportPeriod(12, 2026);
    expect(p.targetMonth).toBe(12);
    expect(p.targetYear).toBe(2026);
    expect(p.startDate.getFullYear()).toBe(2026);
    expect(p.startDate.getMonth()).toBe(11);
    expect(p.endDate.getFullYear()).toBe(2027);
    expect(p.endDate.getMonth()).toBe(0);
  });

  it('aggregates monthly service orders, tickets, NOC, and warehouse stats accurately', async () => {
    prismaMock.serviceOrder.findMany.mockResolvedValue([
      {
        id: 'so-1',
        clientName: 'Budi',
        companyName: 'PT Maju',
        location: 'Bandung',
        issueDescription: 'Mati total',
        status: ServiceOrderStatus.COMPLETED,
        estimatedPrice: 5_000_000,
        createdAt: new Date('2026-12-03T10:00:00Z'),
        ticket: { id: 'tk-1', title: 'Perbaikan Panel', status: TicketStatus.RESOLVED, branch: 'BANDUNG', pic: null },
      },
      {
        id: 'so-2',
        clientName: 'Sari',
        companyName: null,
        location: 'Jakarta',
        issueDescription: 'Flicker',
        status: ServiceOrderStatus.APPROVED,
        estimatedPrice: 2_500_000,
        createdAt: new Date('2026-12-04T10:00:00Z'),
        ticket: null,
      },
      {
        id: 'so-3',
        clientName: 'Andi',
        companyName: null,
        location: 'Surabaya',
        issueDescription: 'Cek',
        status: ServiceOrderStatus.PENDING,
        estimatedPrice: null,
        createdAt: new Date('2026-12-05T10:00:00Z'),
        ticket: null,
      },
    ]);

    prismaMock.ticket.findMany.mockResolvedValue([
      {
        id: 'tk-1',
        title: 'Perbaikan Panel',
        type: TicketType.CLIENT_SERVICE,
        branch: 'BANDUNG',
        status: TicketStatus.RESOLVED,
        verificationStatus: VerificationStatus.VERIFIED,
        createdAt: new Date('2026-12-03T11:00:00Z'),
        site: null,
        pic: { id: 'u1', name: 'Teknisi A', username: 'teka' },
        verifiedBy: { id: 'u2', name: 'Admin' },
        serviceOrder: null,
      },
      {
        id: 'tk-2',
        title: 'Gangguan NOC Dago',
        type: TicketType.NOC_INTERNAL,
        branch: 'BANDUNG',
        status: TicketStatus.IN_PROGRESS,
        verificationStatus: VerificationStatus.PENDING,
        createdAt: new Date('2026-12-04T12:00:00Z'),
        site: { id: 's1', name: 'Dago LED', location: 'Bandung' },
        pic: { id: 'u1', name: 'Teknisi A', username: 'teka' },
        verifiedBy: null,
        serviceOrder: null,
      },
    ]);

    prismaMock.stockMovement.findMany.mockResolvedValue([
      {
        id: 'mv-1',
        type: MovementType.SERVICE_PART_OUT,
        quantity: 4,
        notes: 'Pakai modul',
        createdAt: new Date('2026-12-03T12:00:00Z'),
        item: { id: 'it-1', sku: 'LED-P4', name: 'Modul P4', branch: 'BANDUNG', category: 'SPAREPART_ASSET' },
        user: { id: 'u3', name: 'Gudang', role: 'GUDANG' },
        ticket: { id: 'tk-1', title: 'Perbaikan Panel' },
      },
    ]);

    prismaMock.videotronSite.findMany.mockResolvedValue([
      { id: 's1', name: 'Dago', location: 'Bandung', status: SiteStatus.NORMAL, verificationStatus: VerificationStatus.VERIFIED, lastPingAt: null },
      { id: 's2', name: 'Sudirman', location: 'Jakarta', status: SiteStatus.NEEDS_ATTENTION, verificationStatus: VerificationStatus.PENDING, lastPingAt: null },
    ]);

    prismaMock.branchOffice.findMany.mockResolvedValue([
      { code: 'BANDUNG', name: 'Cabang Bandung' },
    ]);

    const result = await service.buildExecutiveMonthlyReport(12, 2026);
    expect(result.summary.serviceOrders.total).toBe(3);
    expect(result.summary.serviceOrders.totalEstimatedRevenue).toBe(7_500_000);
    expect(result.summary.serviceOrders.completedRevenue).toBe(5_000_000);
    expect(result.summary.tickets.resolved).toBe(1);
    expect(result.summary.tickets.verified).toBe(1);
    expect(result.summary.noc.normalSites).toBe(1);
    expect(result.summary.noc.attentionSites).toBe(1);
    expect(result.summary.warehouse.totalServiceOut).toBe(4);
    expect(result.branchBreakdown[0]?.ticketCount).toBe(2);
  });

  it('generates category-specific Excel and PDF outputs cleanly', async () => {
    prismaMock.serviceOrder.findMany.mockResolvedValue([]);
    prismaMock.ticket.findMany.mockResolvedValue([]);
    prismaMock.stockMovement.findMany.mockResolvedValue([
      {
        id: 'mv-1',
        type: MovementType.IN,
        quantity: 10,
        notes: 'Restock awal',
        createdAt: new Date('2026-12-03T12:00:00Z'),
        item: {
          id: 'it-1',
          sku: 'LED-P4',
          name: 'Modul P4',
          branch: 'BANDUNG',
          category: 'SPAREPART_ASSET',
        },
        user: { id: 'u3', name: 'Gudang', role: 'GUDANG' },
        ticket: null,
      },
    ]);
    prismaMock.videotronSite.findMany.mockResolvedValue([]);
    prismaMock.branchOffice.findMany.mockResolvedValue([]);

    expect(normalizeReportCategory('movements')).toBe('movements');
    expect(normalizeReportCategory('unknown')).toBe('all');

    const excelRes = await service.generateExecutiveExcelBuffer(
      12,
      2026,
      undefined,
      'movements',
    );
    expect(excelRes.filename).toBe('Laporan-Mutasi-Gudang-VISITIGA-2026-12.xlsx');
    expect(excelRes.buffer.length).toBeGreaterThan(100);

    const pdfRes = await service.generateExecutivePdfBuffer(
      12,
      2026,
      undefined,
      'tickets',
    );
    expect(pdfRes.filename).toBe('Laporan-Tiket-NOC-VISITIGA-2026-12.pdf');
    expect(pdfRes.buffer.length).toBeGreaterThan(100);
  });
});
