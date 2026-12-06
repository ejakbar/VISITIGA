import { Controller, Get, Injectable, Module, Query, Res } from '@nestjs/common';
import {
  MovementType,
  Role,
  ServiceOrderStatus,
  SiteStatus,
  TicketStatus,
  TicketType,
  VerificationStatus,
} from '@prisma/client';
import ExcelJS from 'exceljs';
import type { Response } from 'express';
import PDFDocument from 'pdfkit';
import { Roles } from '../common/decorators/roles.decorator';
import { PrismaService } from '../prisma/prisma.service';

export type ReportCategory = 'all' | 'orders' | 'tickets' | 'movements';

export function resolveReportPeriod(month?: number, year?: number) {
  const now = new Date();
  const targetMonth =
    month && Number.isFinite(month) && month >= 1 && month <= 12
      ? Math.trunc(month)
      : now.getMonth() + 1;
  const targetYear =
    year && Number.isFinite(year) && year >= 2020 && year <= 2100
      ? Math.trunc(year)
      : now.getFullYear();

  const startDate = new Date(targetYear, targetMonth - 1, 1);
  const endDate = new Date(targetYear, targetMonth, 1);
  const label = startDate.toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  });

  return { targetMonth, targetYear, startDate, endDate, label };
}

export function normalizeReportCategory(category?: string): ReportCategory {
  const clean = category?.trim().toLowerCase();
  if (clean === 'orders' || clean === 'tickets' || clean === 'movements') {
    return clean;
  }
  return 'all';
}

function formatRupiah(value?: number | null): string {
  if (!value || !Number.isFinite(value)) return 'Rp 0';
  return `Rp ${Math.round(value).toLocaleString('id-ID')}`;
}

function normalizeBranchQuery(branch?: string): string | undefined {
  const cleaned = branch?.trim().toUpperCase();
  if (!cleaned || cleaned === 'ALL' || cleaned === 'SEMUA') return undefined;
  return cleaned;
}

const CATEGORY_FILENAME_PREFIX: Record<ReportCategory, string> = {
  all: 'Laporan-Bulanan-VISITIGA',
  orders: 'Laporan-Pengajuan-Servis-VISITIGA',
  tickets: 'Laporan-Tiket-NOC-VISITIGA',
  movements: 'Laporan-Mutasi-Gudang-VISITIGA',
};

const CATEGORY_PDF_TITLE: Record<ReportCategory, string> = {
  all: 'PT VISITIGA MEDIA — LAPORAN BULANAN OPERASIONAL & SERVIS',
  orders: 'PT VISITIGA MEDIA — LAPORAN BULANAN PENGAJUAN SERVIS KLIEN',
  tickets: 'PT VISITIGA MEDIA — LAPORAN BULANAN TIKET SERVIS & NOC',
  movements: 'PT VISITIGA MEDIA — LAPORAN BULANAN MUTASI STOK GUDANG',
};

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async buildExecutiveMonthlyReport(
    month?: number,
    year?: number,
    branch?: string,
  ) {
    const period = resolveReportPeriod(month, year);
    const normalizedBranch = normalizeBranchQuery(branch);

    const [serviceOrders, tickets, movements, nocSites, branches] =
      await Promise.all([
        this.prisma.serviceOrder.findMany({
          where: {
            createdAt: { gte: period.startDate, lt: period.endDate },
            ...(normalizedBranch
              ? { ticket: { is: { branch: normalizedBranch } } }
              : {}),
          },
          include: {
            ticket: {
              select: {
                id: true,
                title: true,
                status: true,
                branch: true,
                pic: { select: { id: true, name: true, username: true } },
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.ticket.findMany({
          where: {
            createdAt: { gte: period.startDate, lt: period.endDate },
            ...(normalizedBranch ? { branch: normalizedBranch } : {}),
          },
          include: {
            site: { select: { id: true, name: true, location: true } },
            pic: { select: { id: true, name: true, username: true } },
            verifiedBy: { select: { id: true, name: true } },
            serviceOrder: {
              select: {
                id: true,
                clientName: true,
                companyName: true,
                estimatedPrice: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.stockMovement.findMany({
          where: {
            createdAt: { gte: period.startDate, lt: period.endDate },
            ...(normalizedBranch ? { item: { branch: normalizedBranch } } : {}),
          },
          include: {
            item: {
              select: {
                id: true,
                sku: true,
                name: true,
                branch: true,
                category: true,
              },
            },
            user: { select: { id: true, name: true, role: true } },
            ticket: { select: { id: true, title: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.videotronSite.findMany({
          select: {
            id: true,
            name: true,
            location: true,
            status: true,
            verificationStatus: true,
            lastPingAt: true,
          },
          orderBy: { name: 'asc' },
        }),
        this.prisma.branchOffice.findMany({
          where: { isActive: true },
          select: { code: true, name: true },
          orderBy: { code: 'asc' },
        }),
      ]);

    const serviceOrdersSummary = {
      total: serviceOrders.length,
      pending: serviceOrders.filter(
        (o) => o.status === ServiceOrderStatus.PENDING,
      ).length,
      approved: serviceOrders.filter(
        (o) => o.status === ServiceOrderStatus.APPROVED,
      ).length,
      rejected: serviceOrders.filter(
        (o) => o.status === ServiceOrderStatus.REJECTED,
      ).length,
      completed: serviceOrders.filter(
        (o) => o.status === ServiceOrderStatus.COMPLETED,
      ).length,
      totalEstimatedRevenue: serviceOrders
        .filter(
          (o) =>
            o.status === ServiceOrderStatus.APPROVED ||
            o.status === ServiceOrderStatus.COMPLETED,
        )
        .reduce((acc, o) => acc + (o.estimatedPrice ?? 0), 0),
      completedRevenue: serviceOrders
        .filter((o) => o.status === ServiceOrderStatus.COMPLETED)
        .reduce((acc, o) => acc + (o.estimatedPrice ?? 0), 0),
    };

    const ticketsSummary = {
      total: tickets.length,
      nocInternal: tickets.filter((t) => t.type === TicketType.NOC_INTERNAL)
        .length,
      clientService: tickets.filter(
        (t) => t.type === TicketType.CLIENT_SERVICE,
      ).length,
      open: tickets.filter((t) => t.status === TicketStatus.OPEN).length,
      inProgress: tickets.filter((t) => t.status === TicketStatus.IN_PROGRESS)
        .length,
      resolved: tickets.filter((t) => t.status === TicketStatus.RESOLVED)
        .length,
      verified: tickets.filter(
        (t) => t.verificationStatus === VerificationStatus.VERIFIED,
      ).length,
      pendingVerification: tickets.filter(
        (t) => t.verificationStatus === VerificationStatus.PENDING,
      ).length,
      needsRevision: tickets.filter(
        (t) => t.verificationStatus === VerificationStatus.NEEDS_REVISION,
      ).length,
    };

    const nocSummary = {
      totalSites: nocSites.length,
      normalSites: nocSites.filter((s) => s.status === SiteStatus.NORMAL)
        .length,
      attentionSites: nocSites.filter(
        (s) => s.status === SiteStatus.NEEDS_ATTENTION,
      ).length,
      verifiedSites: nocSites.filter(
        (s) => s.verificationStatus === VerificationStatus.VERIFIED,
      ).length,
    };

    const warehouseSummary = {
      movementCount: movements.length,
      totalIn: movements
        .filter((m) => m.type === MovementType.IN)
        .reduce((acc, m) => acc + m.quantity, 0),
      totalServiceOut: movements
        .filter((m) => m.type === MovementType.SERVICE_PART_OUT)
        .reduce((acc, m) => acc + m.quantity, 0),
      totalDamagedOut: movements
        .filter((m) => m.type === MovementType.DAMAGED_OUT)
        .reduce((acc, m) => acc + m.quantity, 0),
      netOpname: movements
        .filter((m) => m.type === MovementType.WEEKLY_OPNAME)
        .reduce((acc, m) => acc + m.quantity, 0),
    };

    const branchMap = new Map<string, string>();
    for (const b of branches) {
      branchMap.set(b.code.toUpperCase(), b.name);
    }
    for (const t of tickets) {
      const code = t.branch.toUpperCase();
      if (!branchMap.has(code)) branchMap.set(code, code);
    }
    for (const m of movements) {
      const code = m.item.branch.toUpperCase();
      if (!branchMap.has(code)) branchMap.set(code, code);
    }

    const branchBreakdown = Array.from(branchMap.entries())
      .filter(([code]) => !normalizedBranch || code === normalizedBranch)
      .map(([code, name]) => {
        const branchTickets = tickets.filter(
          (t) => t.branch.toUpperCase() === code,
        );
        const branchMoves = movements.filter(
          (m) => m.item.branch.toUpperCase() === code,
        );
        return {
          branch: code,
          branchName: name,
          ticketCount: branchTickets.length,
          resolvedCount: branchTickets.filter(
            (t) => t.status === TicketStatus.RESOLVED,
          ).length,
          verifiedCount: branchTickets.filter(
            (t) => t.verificationStatus === VerificationStatus.VERIFIED,
          ).length,
          serviceOutQty: branchMoves
            .filter((m) => m.type === MovementType.SERVICE_PART_OUT)
            .reduce((acc, m) => acc + m.quantity, 0),
          movementCount: branchMoves.length,
        };
      });

    return {
      period: {
        month: period.targetMonth,
        year: period.targetYear,
        label: period.label,
      },
      branchFilter: normalizedBranch ?? 'ALL',
      generatedAt: new Date().toISOString(),
      summary: {
        serviceOrders: serviceOrdersSummary,
        tickets: ticketsSummary,
        noc: nocSummary,
        warehouse: warehouseSummary,
      },
      branchBreakdown,
      serviceOrders,
      tickets,
      movements,
    };
  }

  private appendSummaryRows(
    workbook: ExcelJS.Workbook,
    sheetName: string,
    rows: Array<{ metric: string; value: string | number; note: string }>,
  ) {
    const sheet = workbook.addWorksheet(sheetName);
    sheet.columns = [
      { header: 'Kategori / Metrik', key: 'metric', width: 40 },
      { header: 'Nilai', key: 'value', width: 28 },
      { header: 'Keterangan', key: 'note', width: 46 },
    ];
    sheet.getRow(1).font = { bold: true };
    sheet.addRows(rows);
    return sheet;
  }

  private appendServiceOrdersSheet(
    workbook: ExcelJS.Workbook,
    report: Awaited<ReturnType<ReportsService['buildExecutiveMonthlyReport']>>,
  ) {
    const sheet = workbook.addWorksheet('Pengajuan Servis Klien');
    sheet.columns = [
      { header: 'Tanggal Pengajuan', key: 'createdAt', width: 22 },
      { header: 'Nama Klien', key: 'clientName', width: 24 },
      { header: 'Perusahaan', key: 'companyName', width: 26 },
      { header: 'Lokasi', key: 'location', width: 28 },
      { header: 'Status', key: 'status', width: 16 },
      { header: 'Estimasi Biaya (Rp)', key: 'estimatedPrice', width: 20 },
      { header: 'Tiket Terkait', key: 'ticketTitle', width: 32 },
      { header: 'PIC Lapangan', key: 'picName', width: 22 },
      { header: 'Keluhan', key: 'issueDescription', width: 42 },
    ];
    sheet.getRow(1).font = { bold: true };
    for (const order of report.serviceOrders) {
      sheet.addRow({
        createdAt: new Date(order.createdAt).toLocaleString('id-ID'),
        clientName: order.clientName,
        companyName: order.companyName ?? '-',
        location: order.location,
        status: order.status,
        estimatedPrice: order.estimatedPrice ?? 0,
        ticketTitle: order.ticket?.title ?? '-',
        picName: order.ticket?.pic?.name ?? '-',
        issueDescription: order.issueDescription,
      });
    }
  }

  private appendTicketsSheet(
    workbook: ExcelJS.Workbook,
    report: Awaited<ReturnType<ReportsService['buildExecutiveMonthlyReport']>>,
  ) {
    const sheet = workbook.addWorksheet('Tiket Servis & NOC');
    sheet.columns = [
      { header: 'Tanggal Dibuat', key: 'createdAt', width: 22 },
      { header: 'Judul Tiket', key: 'title', width: 34 },
      { header: 'Tipe', key: 'type', width: 18 },
      { header: 'Cabang', key: 'branch', width: 14 },
      { header: 'Status', key: 'status', width: 16 },
      { header: 'Status Verifikasi', key: 'verificationStatus', width: 18 },
      { header: 'PIC Teknisi', key: 'picName', width: 22 },
      { header: 'Site NOC / Klien', key: 'target', width: 28 },
      { header: 'Diverifikasi Oleh', key: 'verifiedBy', width: 22 },
    ];
    sheet.getRow(1).font = { bold: true };
    for (const t of report.tickets) {
      sheet.addRow({
        createdAt: new Date(t.createdAt).toLocaleString('id-ID'),
        title: t.title,
        type: t.type,
        branch: t.branch,
        status: t.status,
        verificationStatus: t.verificationStatus,
        picName: t.pic?.name ?? '-',
        target:
          t.site?.name ??
          t.serviceOrder?.companyName ??
          t.serviceOrder?.clientName ??
          '-',
        verifiedBy: t.verifiedBy?.name ?? '-',
      });
    }
  }

  private appendMovementsSheet(
    workbook: ExcelJS.Workbook,
    report: Awaited<ReturnType<ReportsService['buildExecutiveMonthlyReport']>>,
  ) {
    const sheet = workbook.addWorksheet('Mutasi Stok Gudang');
    sheet.columns = [
      { header: 'Tanggal', key: 'createdAt', width: 22 },
      { header: 'Cabang', key: 'branch', width: 14 },
      { header: 'SKU', key: 'sku', width: 18 },
      { header: 'Nama Barang', key: 'itemName', width: 30 },
      { header: 'Tipe Mutasi', key: 'type', width: 20 },
      { header: 'Qty', key: 'quantity', width: 10 },
      { header: 'Petugas', key: 'userName', width: 22 },
      { header: 'Tiket', key: 'ticketTitle', width: 28 },
      { header: 'Catatan', key: 'notes', width: 34 },
    ];
    sheet.getRow(1).font = { bold: true };
    for (const mv of report.movements) {
      sheet.addRow({
        createdAt: new Date(mv.createdAt).toLocaleString('id-ID'),
        branch: mv.item.branch,
        sku: mv.item.sku,
        itemName: mv.item.name,
        type: mv.type,
        quantity: mv.quantity,
        userName: mv.user ? `${mv.user.name} (${mv.user.role})` : 'System',
        ticketTitle: mv.ticket?.title ?? '-',
        notes: mv.notes ?? '-',
      });
    }
  }

  async generateExecutiveExcelBuffer(
    month?: number,
    year?: number,
    branch?: string,
    category?: string,
  ): Promise<{ buffer: Buffer; filename: string }> {
    const report = await this.buildExecutiveMonthlyReport(month, year, branch);
    const resolvedCategory = normalizeReportCategory(category);
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'VISITIGA MEDIA Portal';
    workbook.created = new Date();

    const branchLabel =
      report.branchFilter === 'ALL' ? 'Semua Cabang' : report.branchFilter;

    if (resolvedCategory === 'orders') {
      this.appendSummaryRows(workbook, 'Ringkasan Servis Klien', [
        {
          metric: 'Periode Laporan',
          value: report.period.label,
          note: `Filter Cabang: ${branchLabel}`,
        },
        {
          metric: 'Total Pengajuan Servis',
          value: report.summary.serviceOrders.total,
          note: `Pending: ${report.summary.serviceOrders.pending} · Disetujui: ${report.summary.serviceOrders.approved} · Selesai: ${report.summary.serviceOrders.completed} · Ditolak: ${report.summary.serviceOrders.rejected}`,
        },
        {
          metric: 'Estimasi Nilai Servis (Disetujui + Selesai)',
          value: formatRupiah(
            report.summary.serviceOrders.totalEstimatedRevenue,
          ),
          note: `Terealisasi (Completed): ${formatRupiah(report.summary.serviceOrders.completedRevenue)}`,
        },
      ]);
      this.appendServiceOrdersSheet(workbook, report);
    } else if (resolvedCategory === 'tickets') {
      const summarySheet = this.appendSummaryRows(
        workbook,
        'Ringkasan Tiket & NOC',
        [
          {
            metric: 'Periode Laporan',
            value: report.period.label,
            note: `Filter Cabang: ${branchLabel}`,
          },
          {
            metric: 'Total Tiket Servis & NOC',
            value: report.summary.tickets.total,
            note: `NOC Internal: ${report.summary.tickets.nocInternal} · Servis Klien: ${report.summary.tickets.clientService}`,
          },
          {
            metric: 'Progres Penyelesaian Tiket',
            value: `${report.summary.tickets.resolved} Selesai`,
            note: `Open: ${report.summary.tickets.open} · Progress: ${report.summary.tickets.inProgress}`,
          },
          {
            metric: 'Verifikasi Tiket',
            value: `${report.summary.tickets.verified} Terverifikasi`,
            note: `Menunggu: ${report.summary.tickets.pendingVerification} · Revisi: ${report.summary.tickets.needsRevision}`,
          },
          {
            metric: 'Status Infrastruktur Site NOC',
            value: `${report.summary.noc.normalSites}/${report.summary.noc.totalSites} Normal`,
            note: `Perlu Perhatian: ${report.summary.noc.attentionSites} · Site Terverifikasi: ${report.summary.noc.verifiedSites}`,
          },
        ],
      );
      summarySheet.addRow({});
      const hdr = summarySheet.addRow({
        metric: 'REKAP TIKET PER CABANG',
        value: 'Selesai / Total',
        note: 'Terverifikasi',
      });
      hdr.font = { bold: true };
      for (const row of report.branchBreakdown) {
        summarySheet.addRow({
          metric: `${row.branchName} (${row.branch})`,
          value: `${row.resolvedCount} / ${row.ticketCount}`,
          note: `${row.verifiedCount} tiket terverifikasi`,
        });
      }
      this.appendTicketsSheet(workbook, report);
    } else if (resolvedCategory === 'movements') {
      const summarySheet = this.appendSummaryRows(
        workbook,
        'Ringkasan Mutasi Gudang',
        [
          {
            metric: 'Periode Laporan',
            value: report.period.label,
            note: `Filter Cabang: ${branchLabel}`,
          },
          {
            metric: 'Total Transaksi Mutasi',
            value: report.summary.warehouse.movementCount,
            note: 'Seluruh transaksi stok masuk, keluar servis, rusak, dan opname',
          },
          {
            metric: 'Barang Masuk (IN)',
            value: `+${report.summary.warehouse.totalIn}`,
            note: 'Penambahan / restock inventaris',
          },
          {
            metric: 'Pemakaian Servis (SERVICE_PART_OUT)',
            value: `-${report.summary.warehouse.totalServiceOut}`,
            note: 'Pengeluaran suku cadang untuk tiket lapangan',
          },
          {
            metric: 'Barang Rusak & Selisih Opname',
            value: `-${report.summary.warehouse.totalDamagedOut}`,
            note: `Net Opname: ${report.summary.warehouse.netOpname}`,
          },
        ],
      );
      summarySheet.addRow({});
      const hdr = summarySheet.addRow({
        metric: 'REKAP MUTASI PER CABANG',
        value: 'Total Transaksi',
        note: 'Keluar Servis',
      });
      hdr.font = { bold: true };
      for (const row of report.branchBreakdown) {
        summarySheet.addRow({
          metric: `${row.branchName} (${row.branch})`,
          value: `${row.movementCount} mutasi`,
          note: `Keluar Servis: ${row.serviceOutQty} unit`,
        });
      }
      this.appendMovementsSheet(workbook, report);
    } else {
      const summarySheet = this.appendSummaryRows(
        workbook,
        'Ringkasan Eksekutif',
        [
          {
            metric: 'Periode Laporan',
            value: report.period.label,
            note: `Filter Cabang: ${branchLabel}`,
          },
          {
            metric: 'Total Pengajuan Servis Klien',
            value: report.summary.serviceOrders.total,
            note: `Pending: ${report.summary.serviceOrders.pending}, Disetujui: ${report.summary.serviceOrders.approved}, Selesai: ${report.summary.serviceOrders.completed}`,
          },
          {
            metric: 'Total Nilai Estimasi Servis (Disetujui + Selesai)',
            value: formatRupiah(
              report.summary.serviceOrders.totalEstimatedRevenue,
            ),
            note: `Terealisasi (Completed): ${formatRupiah(report.summary.serviceOrders.completedRevenue)}`,
          },
          {
            metric: 'Total Tiket Servis & NOC',
            value: report.summary.tickets.total,
            note: `Selesai: ${report.summary.tickets.resolved}, Proses: ${report.summary.tickets.inProgress}, Terbuka: ${report.summary.tickets.open}`,
          },
          {
            metric: 'Verifikasi Tiket oleh Admin/Super Admin',
            value: `${report.summary.tickets.verified} Terverifikasi`,
            note: `Menunggu: ${report.summary.tickets.pendingVerification}, Revisi: ${report.summary.tickets.needsRevision}`,
          },
          {
            metric: 'Status Site NOC Videotron',
            value: `${report.summary.noc.normalSites}/${report.summary.noc.totalSites} Normal`,
            note: `Perlu Perhatian: ${report.summary.noc.attentionSites}`,
          },
          {
            metric: 'Mutasi Stok Gudang',
            value: `${report.summary.warehouse.movementCount} Transaksi`,
            note: `Masuk: +${report.summary.warehouse.totalIn}, Keluar Servis: -${report.summary.warehouse.totalServiceOut}, Rusak: -${report.summary.warehouse.totalDamagedOut}`,
          },
        ],
      );
      summarySheet.addRow({});
      const hdr = summarySheet.addRow({
        metric: 'REKAP OPERASIONAL PER CABANG',
        value: 'Tiket (Selesai / Total)',
        note: 'Pemakaian Sparepart & Mutasi',
      });
      hdr.font = { bold: true };
      for (const row of report.branchBreakdown) {
        summarySheet.addRow({
          metric: `${row.branchName} (${row.branch})`,
          value: `${row.resolvedCount} / ${row.ticketCount} tiket (${row.verifiedCount} verified)`,
          note: `Sparepart Servis: ${row.serviceOutQty} unit (${row.movementCount} mutasi)`,
        });
      }
      this.appendServiceOrdersSheet(workbook, report);
      this.appendTicketsSheet(workbook, report);
      this.appendMovementsSheet(workbook, report);
    }

    const arrayBuf = await workbook.xlsx.writeBuffer();
    const paddedMonth = String(report.period.month).padStart(2, '0');
    return {
      buffer: Buffer.from(arrayBuf),
      filename: `${CATEGORY_FILENAME_PREFIX[resolvedCategory]}-${report.period.year}-${paddedMonth}.xlsx`,
    };
  }

  private buildPdfKpiCards(
    resolvedCategory: ReportCategory,
    report: Awaited<ReturnType<ReportsService['buildExecutiveMonthlyReport']>>,
  ) {
    if (resolvedCategory === 'orders') {
      return [
        {
          title: 'TOTAL PENGAJUAN',
          value: `${report.summary.serviceOrders.total} Order`,
          sub: `Menunggu Review: ${report.summary.serviceOrders.pending}`,
        },
        {
          title: 'SEDANG DIPROSES',
          value: `${report.summary.serviceOrders.approved} Order`,
          sub: `Ditolak: ${report.summary.serviceOrders.rejected} order`,
        },
        {
          title: 'SERVIS SELESAI',
          value: `${report.summary.serviceOrders.completed} Order`,
          sub: 'Tiket lapangan telah dituntaskan',
        },
        {
          title: 'ESTIMASI PENDAPATAN',
          value: formatRupiah(
            report.summary.serviceOrders.totalEstimatedRevenue,
          ),
          sub: `Terealisasi: ${formatRupiah(report.summary.serviceOrders.completedRevenue)}`,
        },
      ];
    }

    if (resolvedCategory === 'tickets') {
      return [
        {
          title: 'TOTAL TIKET',
          value: `${report.summary.tickets.total} Tiket`,
          sub: `NOC: ${report.summary.tickets.nocInternal} | Klien: ${report.summary.tickets.clientService}`,
        },
        {
          title: 'STATUS PENGERJAAN',
          value: `${report.summary.tickets.resolved} Selesai`,
          sub: `Open: ${report.summary.tickets.open} | Progress: ${report.summary.tickets.inProgress}`,
        },
        {
          title: 'VERIFIKASI ADMIN',
          value: `${report.summary.tickets.verified} Verified`,
          sub: `Pending: ${report.summary.tickets.pendingVerification} | Revisi: ${report.summary.tickets.needsRevision}`,
        },
        {
          title: 'INFRASTRUKTUR NOC',
          value: `${report.summary.noc.normalSites}/${report.summary.noc.totalSites} Normal`,
          sub: `Perlu Perhatian: ${report.summary.noc.attentionSites} site`,
        },
      ];
    }

    if (resolvedCategory === 'movements') {
      return [
        {
          title: 'TOTAL TRANSAKSI',
          value: `${report.summary.warehouse.movementCount} Mutasi`,
          sub: `Periode: ${report.period.label}`,
        },
        {
          title: 'BARANG MASUK (IN)',
          value: `+${report.summary.warehouse.totalIn} Unit`,
          sub: 'Restock & penerimaan gudang',
        },
        {
          title: 'KELUAR SERVIS',
          value: `-${report.summary.warehouse.totalServiceOut} Unit`,
          sub: 'Pemakaian suku cadang tiket',
        },
        {
          title: 'RUSAK & OPNAME',
          value: `-${report.summary.warehouse.totalDamagedOut} Unit`,
          sub: `Net Opname: ${report.summary.warehouse.netOpname} unit`,
        },
      ];
    }

    return [
      {
        title: 'PENGAJUAN SERVIS',
        value: `${report.summary.serviceOrders.total} Order`,
        sub: `Selesai: ${report.summary.serviceOrders.completed} | Disetujui: ${report.summary.serviceOrders.approved}`,
      },
      {
        title: 'ESTIMASI PENDAPATAN',
        value: formatRupiah(report.summary.serviceOrders.totalEstimatedRevenue),
        sub: `Selesai: ${formatRupiah(report.summary.serviceOrders.completedRevenue)}`,
      },
      {
        title: 'TIKET SERVIS & NOC',
        value: `${report.summary.tickets.resolved}/${report.summary.tickets.total} Selesai`,
        sub: `Verified: ${report.summary.tickets.verified} | Pending: ${report.summary.tickets.pendingVerification}`,
      },
      {
        title: 'NOC & MUTASI STOK',
        value: `${report.summary.noc.normalSites}/${report.summary.noc.totalSites} Site Normal`,
        sub: `Mutasi: ${report.summary.warehouse.movementCount} (Servis -${report.summary.warehouse.totalServiceOut})`,
      },
    ];
  }

  async generateExecutivePdfBuffer(
    month?: number,
    year?: number,
    branch?: string,
    category?: string,
  ): Promise<{ buffer: Buffer; filename: string }> {
    const report = await this.buildExecutiveMonthlyReport(month, year, branch);
    const resolvedCategory = normalizeReportCategory(category);
    const paddedMonth = String(report.period.month).padStart(2, '0');
    const filename = `${CATEGORY_FILENAME_PREFIX[resolvedCategory]}-${report.period.year}-${paddedMonth}.pdf`;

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

      // Kop Dokumen
      doc
        .fontSize(15)
        .font('Helvetica-Bold')
        .fillColor('#141c27')
        .text(CATEGORY_PDF_TITLE[resolvedCategory], 36, 36);
      doc
        .fontSize(9.5)
        .font('Helvetica')
        .fillColor('#475569')
        .text(
          `Periode: ${report.period.label}   |   Cabang: ${report.branchFilter === 'ALL' ? 'Semua Cabang' : report.branchFilter}   |   Dicetak: ${new Date(report.generatedAt).toLocaleString('id-ID')}`,
          36,
          57,
        );
      doc
        .moveTo(36, 75)
        .lineTo(805, 75)
        .lineWidth(1.5)
        .strokeColor('#f25f22')
        .stroke();

      // Ringkasan KPI Boxes sesuai kelompok aktif
      const kpiCards = this.buildPdfKpiCards(resolvedCategory, report);
      let cardX = 36;
      const cardY = 88;
      const cardW = 185;
      const cardH = 54;
      for (const card of kpiCards) {
        doc
          .roundedRect(cardX, cardY, cardW, cardH, 6)
          .fillAndStroke('#f8fafc', '#cbd5e1');
        doc
          .font('Helvetica-Bold')
          .fontSize(7.5)
          .fillColor('#64748b')
          .text(card.title, cardX + 10, cardY + 8, { width: cardW - 20 });
        doc
          .font('Helvetica-Bold')
          .fontSize(12)
          .fillColor('#141c27')
          .text(card.value, cardX + 10, cardY + 20, { width: cardW - 20 });
        doc
          .font('Helvetica')
          .fontSize(7.5)
          .fillColor('#475569')
          .text(card.sub, cardX + 10, cardY + 37, { width: cardW - 20 });
        cardX += cardW + 9;
      }

      let cursorY = 158;

      const drawSectionHeader = (title: string) => {
        if (cursorY > 510) {
          doc.addPage();
          cursorY = 36;
        }
        doc
          .font('Helvetica-Bold')
          .fontSize(10.5)
          .fillColor('#141c27')
          .text(title, 36, cursorY);
        cursorY += 16;
      };

      const drawTableHeader = (
        cols: Array<{ text: string; width: number; align?: 'left' | 'right' | 'center' }>,
      ) => {
        if (cursorY > 520) {
          doc.addPage();
          cursorY = 36;
        }
        doc.rect(36, cursorY, 769, 20).fill('#141c27');
        let x = 42;
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#ffffff');
        for (const col of cols) {
          doc.text(col.text, x, cursorY + 6, {
            width: col.width,
            align: col.align ?? 'left',
          });
          x += col.width + 6;
        }
        cursorY += 20;
      };

      const drawTableRow = (
        cols: Array<{ text: string; width: number; align?: 'left' | 'right' | 'center' }>,
        index: number,
        onRepeatHeader: () => void,
      ) => {
        if (cursorY > 545) {
          doc.addPage();
          cursorY = 36;
          onRepeatHeader();
        }
        if (index % 2 === 1) {
          doc.rect(36, cursorY, 769, 19).fill('#f8fafc');
        }
        let x = 42;
        doc.font('Helvetica').fontSize(7.8).fillColor('#1e293b');
        for (const col of cols) {
          doc.text(col.text, x, cursorY + 5, {
            width: col.width,
            align: col.align ?? 'left',
            ellipsis: true,
            lineBreak: false,
          });
          x += col.width + 6;
        }
        cursorY += 19;
      };

      const renderOrdersSection = () => {
        drawSectionHeader(
          `Rekap Pengajuan Servis Klien (${report.serviceOrders.length} data)`,
        );
        const orderCols = [
          { text: 'Tanggal', width: 78 },
          { text: 'Klien / Perusahaan', width: 155 },
          { text: 'Lokasi', width: 145 },
          { text: 'Status', width: 75, align: 'center' as const },
          { text: 'Estimasi Biaya', width: 95, align: 'right' as const },
          { text: 'PIC & Tiket', width: 175 },
        ];
        const drawOrderHeader = () => drawTableHeader(orderCols);
        drawOrderHeader();

        if (report.serviceOrders.length === 0) {
          doc
            .font('Helvetica-Oblique')
            .fontSize(8.5)
            .fillColor('#64748b')
            .text('Belum ada pengajuan servis klien pada periode ini.', 42, cursorY + 6);
          cursorY += 24;
        } else {
          report.serviceOrders.forEach((order, idx) => {
            drawTableRow(
              [
                {
                  text: new Date(order.createdAt).toLocaleDateString('id-ID'),
                  width: 78,
                },
                {
                  text: order.companyName
                    ? `${order.clientName} (${order.companyName})`
                    : order.clientName,
                  width: 155,
                },
                { text: order.location, width: 145 },
                { text: order.status, width: 75, align: 'center' },
                {
                  text: order.estimatedPrice
                    ? formatRupiah(order.estimatedPrice)
                    : '-',
                  width: 95,
                  align: 'right',
                },
                {
                  text: order.ticket
                    ? `${order.ticket.pic?.name ?? 'Belum ditugaskan'} · ${order.ticket.title}`
                    : '-',
                  width: 175,
                },
              ],
              idx,
              drawOrderHeader,
            );
          });
        }
        cursorY += 14;
      };

      const renderTicketsSection = () => {
        drawSectionHeader(
          `Rekap Tiket Servis & NOC (${report.tickets.length} data)`,
        );
        const ticketCols = [
          { text: 'Tanggal', width: 74 },
          { text: 'Judul Tiket', width: 195 },
          { text: 'Tipe', width: 88 },
          { text: 'Cabang', width: 72 },
          { text: 'Status', width: 76, align: 'center' as const },
          { text: 'Verifikasi', width: 88, align: 'center' as const },
          { text: 'PIC Teknisi', width: 130 },
        ];
        const drawTicketHeader = () => drawTableHeader(ticketCols);
        drawTicketHeader();

        if (report.tickets.length === 0) {
          doc
            .font('Helvetica-Oblique')
            .fontSize(8.5)
            .fillColor('#64748b')
            .text('Belum ada tiket servis maupun NOC pada periode ini.', 42, cursorY + 6);
          cursorY += 24;
        } else {
          report.tickets.forEach((t, idx) => {
            drawTableRow(
              [
                {
                  text: new Date(t.createdAt).toLocaleDateString('id-ID'),
                  width: 74,
                },
                { text: t.title, width: 195 },
                { text: t.type, width: 88 },
                { text: t.branch, width: 72 },
                { text: t.status, width: 76, align: 'center' },
                { text: t.verificationStatus, width: 88, align: 'center' },
                { text: t.pic?.name ?? '-', width: 130 },
              ],
              idx,
              drawTicketHeader,
            );
          });
        }
        cursorY += 14;
      };

      const renderMovementsSection = () => {
        drawSectionHeader(
          `Rekap Mutasi Stok Gudang (${report.movements.length} transaksi)`,
        );
        const moveCols = [
          { text: 'Tanggal', width: 72 },
          { text: 'Cabang', width: 65 },
          { text: 'SKU', width: 86 },
          { text: 'Nama Barang', width: 145 },
          { text: 'Tipe Mutasi', width: 105 },
          { text: 'Qty', width: 42, align: 'right' as const },
          { text: 'Petugas & Catatan', width: 205 },
        ];
        const drawMoveHeader = () => drawTableHeader(moveCols);
        drawMoveHeader();

        if (report.movements.length === 0) {
          doc
            .font('Helvetica-Oblique')
            .fontSize(8.5)
            .fillColor('#64748b')
            .text('Belum ada mutasi stok gudang pada periode ini.', 42, cursorY + 6);
          cursorY += 24;
        } else {
          report.movements.forEach((m, idx) => {
            drawTableRow(
              [
                {
                  text: new Date(m.createdAt).toLocaleDateString('id-ID'),
                  width: 72,
                },
                { text: m.item.branch, width: 65 },
                { text: m.item.sku, width: 86 },
                { text: m.item.name, width: 145 },
                { text: m.type, width: 105 },
                { text: String(m.quantity), width: 42, align: 'right' },
                {
                  text: `${m.user ? m.user.name : 'System'} · ${m.notes ?? m.ticket?.title ?? '-'}`,
                  width: 205,
                },
              ],
              idx,
              drawMoveHeader,
            );
          });
        }
        cursorY += 14;
      };

      if (resolvedCategory === 'orders') {
        renderOrdersSection();
      } else if (resolvedCategory === 'tickets') {
        renderTicketsSection();
      } else if (resolvedCategory === 'movements') {
        renderMovementsSection();
      } else {
        renderOrdersSection();
        renderTicketsSection();
        renderMovementsSection();
      }

      doc.end();
    });

    return { buffer, filename };
  }
}

@Controller('reports')
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('monthly')
  getMonthlyExecutiveReport(
    @Query('month') month?: string,
    @Query('year') year?: string,
    @Query('branch') branch?: string,
  ) {
    return this.reportsService.buildExecutiveMonthlyReport(
      month ? Number(month) : undefined,
      year ? Number(year) : undefined,
      branch,
    );
  }

  @Get('monthly/excel')
  async downloadMonthlyExecutiveExcel(
    @Query('month') month: string | undefined,
    @Query('year') year: string | undefined,
    @Query('branch') branch: string | undefined,
    @Query('category') category: string | undefined,
    @Res() res: Response,
  ) {
    const { buffer, filename } =
      await this.reportsService.generateExecutiveExcelBuffer(
        month ? Number(month) : undefined,
        year ? Number(year) : undefined,
        branch,
        category,
      );

    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': buffer.length,
    });

    res.end(buffer);
  }

  @Get('monthly/pdf')
  async downloadMonthlyExecutivePdf(
    @Query('month') month: string | undefined,
    @Query('year') year: string | undefined,
    @Query('branch') branch: string | undefined,
    @Query('category') category: string | undefined,
    @Res() res: Response,
  ) {
    const { buffer, filename } =
      await this.reportsService.generateExecutivePdfBuffer(
        month ? Number(month) : undefined,
        year ? Number(year) : undefined,
        branch,
        category,
      );

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': buffer.length,
    });

    res.end(buffer);
  }
}

@Module({
  controllers: [ReportsController],
  providers: [ReportsService],
  exports: [ReportsService],
})
export class ReportsModule {}
