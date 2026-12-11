import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import {
  Role,
  UnitHardwareType,
  UnitStatus,
} from '@prisma/client';
import { EventsGateway } from '../events/events.module';
import { PrismaService } from '../prisma/prisma.service';
import {
  computeHardcaseFillStatus,
  WarehouseUnitsService,
} from './warehouse-units.service';

describe('WarehouseUnitsService (Barcode, Hardcase Packing, Cross-Branch RBAC)', () => {
  let service: WarehouseUnitsService;
  let prismaMock: {
    inventoryUnit: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      findUniqueOrThrow: jest.Mock;
      createMany: jest.Mock;
      updateMany: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    inventoryItem: {
      findUnique: jest.Mock;
      update: jest.Mock;
    };
    stockMovement: { create: jest.Mock };
    videotronSite: { findUnique: jest.Mock };
    ticket: { findUnique: jest.Mock };
    projectManifest: {
      createMany: jest.Mock;
      findMany: jest.Mock;
      updateMany: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  beforeEach(async () => {
    prismaMock = {
      inventoryUnit: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        createMany: jest.fn(),
        updateMany: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      inventoryItem: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      stockMovement: { create: jest.fn() },
      videotronSite: { findUnique: jest.fn() },
      ticket: { findUnique: jest.fn() },
      projectManifest: {
        createMany: jest.fn(),
        findMany: jest.fn(),
        updateMany: jest.fn(),
      },
      $transaction: jest.fn((cb: (tx: typeof prismaMock) => unknown) =>
        cb(prismaMock),
      ),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WarehouseUnitsService,
        { provide: PrismaService, useValue: prismaMock },
        {
          provide: EventsGateway,
          useValue: {
            emitDataChanged: jest.fn(),
            emitNotification: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<WarehouseUnitsService>(WarehouseUnitsService);
  });

  it('computes Hardcase fill status accurately (EMPTY, PARTIAL, FULL)', () => {
    expect(computeHardcaseFillStatus(UnitHardwareType.HARDCASE, 6, 0)).toBe('EMPTY');
    expect(computeHardcaseFillStatus(UnitHardwareType.HARDCASE, 6, 4)).toBe('PARTIAL');
    expect(computeHardcaseFillStatus(UnitHardwareType.HARDCASE, 6, 6)).toBe('FULL');
    expect(computeHardcaseFillStatus(UnitHardwareType.HARDCASE, 12, 12)).toBe('FULL');
    expect(computeHardcaseFillStatus(UnitHardwareType.CABINET, null, 0)).toBeNull();
  });

  it('generates N unique serialized barcodes and syncs linked SKU stock', async () => {
    prismaMock.inventoryItem.findUnique.mockResolvedValue({
      id: 'item-1',
      sku: 'MOD-P39',
      branch: 'JAKARTA',
      availableStock: 5,
    });
    prismaMock.inventoryUnit.createMany.mockResolvedValue({ count: 3 });
    prismaMock.inventoryUnit.findMany
      .mockResolvedValueOnce([])
      .mockImplementation(
      ({ where }: { where: { barcodeUid: { in: string[] } } }) =>
        where.barcodeUid.in.map((code) => ({
          id: `u-${code}`,
          barcodeUid: code,
          name: 'Modul LED P3.9',
          unitType: UnitHardwareType.MODULE,
          branch: 'JAKARTA',
          capacity: null,
          status: UnitStatus.AVAILABLE,
          childCabinets: [],
          manifests: [],
        })),
    );

    const res = await service.createUnitsBatch(
      {
        name: 'Modul LED P3.9',
        unitType: UnitHardwareType.MODULE,
        quantity: 3,
        branch: 'JAKARTA',
        itemId: 'item-1',
      },
      {
        id: 'user-jkt',
        name: 'Staff JKT',
        username: 'gudang_jkt',
        role: Role.GUDANG,
        branch: 'JAKARTA',
      },
    );

    expect(res.count).toBe(3);
    const codes = res.units.map((u) => u.barcodeUid);
    expect(new Set(codes).size).toBe(3);
    expect(prismaMock.inventoryItem.update).toHaveBeenCalledWith({
      where: { id: 'item-1' },
      data: { availableStock: { increment: 3 } },
    });
  });

  it('forbids GUDANG from writing or scanning units belonging to another branch (Read-Only cross-branch)', async () => {
    prismaMock.inventoryUnit.findUnique.mockResolvedValue({
      id: 'hc-bdg',
      barcodeUid: 'V3G-BDG-HC-001',
      unitType: UnitHardwareType.HARDCASE,
      branch: 'BANDUNG',
      capacity: 6,
      status: UnitStatus.AVAILABLE,
      childCabinets: [],
    });

    await expect(
      service.packCabinets(
        {
          hardcaseBarcode: 'V3G-BDG-HC-001',
          cabinetBarcodes: ['V3G-BDG-CAB-001'],
        },
        {
          id: 'user-jkt',
          name: 'Staff JKT',
          username: 'gudang_jkt',
          role: Role.GUDANG,
          branch: 'JAKARTA',
        },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects packing cabinets when Hardcase slot capacity (6/12) is exceeded', async () => {
    prismaMock.inventoryUnit.findUnique.mockResolvedValue({
      id: 'hc-1',
      barcodeUid: 'V3G-BDG-HC-001',
      unitType: UnitHardwareType.HARDCASE,
      branch: 'BANDUNG',
      capacity: 6,
      status: UnitStatus.AVAILABLE,
      childCabinets: Array.from({ length: 5 }, (_, idx) => ({
        id: `c-${idx}`,
        barcodeUid: `CAB-${idx}`,
      })),
    });
    prismaMock.inventoryUnit.findMany.mockResolvedValue([
      {
        id: 'cab-new-1',
        barcodeUid: 'V3G-BDG-CAB-006',
        unitType: UnitHardwareType.CABINET,
        branch: 'BANDUNG',
        status: UnitStatus.AVAILABLE,
        parentHardcaseId: null,
      },
      {
        id: 'cab-new-2',
        barcodeUid: 'V3G-BDG-CAB-007',
        unitType: UnitHardwareType.CABINET,
        branch: 'BANDUNG',
        status: UnitStatus.AVAILABLE,
        parentHardcaseId: null,
      },
    ]);

    await expect(
      service.packCabinets(
        {
          hardcaseBarcode: 'V3G-BDG-HC-001',
          cabinetBarcodes: ['V3G-BDG-CAB-006', 'V3G-BDG-CAB-007'],
        },
        {
          id: 'user-bdg',
          name: 'Staff BDG',
          username: 'gudang_bdg',
          role: Role.GUDANG,
          branch: 'BANDUNG',
        },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('cascades packed cabinets automatically on Hardcase outbound scan and deducts SKU stock', async () => {
    prismaMock.videotronSite.findUnique.mockResolvedValue({
      id: 'site-1',
      name: 'Videotron Dago',
      location: 'Bandung',
    });
    prismaMock.inventoryUnit.findMany.mockResolvedValue([
      {
        id: 'hc-1',
        barcodeUid: 'V3G-BDG-HC-001',
        name: 'Hardcase 6 Slot',
        unitType: UnitHardwareType.HARDCASE,
        branch: 'BANDUNG',
        status: UnitStatus.AVAILABLE,
        itemId: null,
        childCabinets: [
          {
            id: 'cab-1',
            barcodeUid: 'V3G-BDG-CAB-001',
            name: 'Kabinet P4',
            unitType: UnitHardwareType.CABINET,
            branch: 'BANDUNG',
            status: UnitStatus.AVAILABLE,
            itemId: 'item-cab',
          },
          {
            id: 'cab-2',
            barcodeUid: 'V3G-BDG-CAB-002',
            name: 'Kabinet P4',
            unitType: UnitHardwareType.CABINET,
            branch: 'BANDUNG',
            status: UnitStatus.AVAILABLE,
            itemId: 'item-cab',
          },
        ],
      },
    ]);
    prismaMock.inventoryItem.findUnique.mockResolvedValue({
      id: 'item-cab',
      availableStock: 10,
      installedStock: 4,
    });
    prismaMock.projectManifest.findMany.mockResolvedValue([]);

    const res = await service.outboundScanToSite(
      {
        siteId: 'site-1',
        barcodes: ['V3G-BDG-HC-001'],
      },
      {
        id: 'user-bdg',
        name: 'Staff BDG',
        username: 'gudang_bdg',
        role: Role.GUDANG,
        branch: 'BANDUNG',
      },
    );

    expect(res.deployedCount).toBe(3); // 1 Hardcase + 2 packed Cabinets
    expect(prismaMock.inventoryUnit.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['hc-1', 'cab-1', 'cab-2'] } },
      data: { status: UnitStatus.DEPLOYED },
    });
    expect(prismaMock.inventoryItem.update).toHaveBeenCalledWith({
      where: { id: 'item-cab' },
      data: { availableStock: 8, installedStock: 6 },
    });
  });

  it('rejects outbound scan if a unit is already DEPLOYED', async () => {
    prismaMock.videotronSite.findUnique.mockResolvedValue({
      id: 'site-1',
      name: 'Videotron Dago',
      location: 'Bandung',
    });
    prismaMock.inventoryUnit.findMany.mockResolvedValue([
      {
        id: 'mod-1',
        barcodeUid: 'V3G-BDG-MOD-001',
        name: 'Modul P4',
        unitType: UnitHardwareType.MODULE,
        branch: 'BANDUNG',
        status: UnitStatus.DEPLOYED,
        itemId: null,
        childCabinets: [],
      },
    ]);

    await expect(
      service.outboundScanToSite(
        { siteId: 'site-1', barcodes: ['V3G-BDG-MOD-001'] },
        {
          id: 'user-bdg',
          name: 'Staff BDG',
          username: 'gudang_bdg',
          role: Role.GUDANG,
          branch: 'BANDUNG',
        },
      ),
    ).rejects.toThrow(ConflictException);
  });
});
