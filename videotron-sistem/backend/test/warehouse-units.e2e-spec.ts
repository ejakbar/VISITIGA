import { Test, TestingModule } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import request from 'supertest';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/main';
import { PrismaService } from './../src/prisma/prisma.service';

describe('Localhost E2E: Barcode Gudang, Hardcase 6/12 Slot, Cross-Branch RBAC, & NOC Project Manifest', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let jwtService: JwtService;
  let accessSecret: string;

  let gudangBdgToken: string;
  let gudangHomeBranch: string;
  let gudangJktToken: string;
  let picToken: string;

  let tempJktUserId: string | undefined;
  let tempSiteId: string | undefined;
  let tempBdgCabinetSkuId: string | undefined;
  let tempJktModuleSkuId: string | undefined;
  const createdUnitIds: string[] = [];

  function signAccessToken(user: {
    id: string;
    username: string;
    role: Role;
  }): string {
    return jwtService.sign(
      {
        sub: user.id,
        username: user.username,
        role: user.role,
        sid: `e2e-${user.id}`,
        type: 'access',
      },
      { secret: accessSecret, expiresIn: '1h' },
    );
  }

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.listen(0);

    prisma = app.get(PrismaService);
    jwtService = app.get(JwtService);
    const configService = app.get(ConfigService);
    accessSecret =
      configService.get<string>('JWT_SECRET') ??
      'visitiga-media-jwt-secret-key-prd-v1-1-2026';

    const [gudangBdg, picUser] = await Promise.all([
      prisma.user.findUniqueOrThrow({ where: { username: 'gudang' } }),
      prisma.user.findUniqueOrThrow({ where: { username: 'pic' } }),
    ]);

    const tempJktUser = await prisma.user.create({
      data: {
        name: 'Staff Gudang Jakarta E2E',
        username: `gudang_jkt_e2e_${Date.now()}`,
        email: `gudang.jkt.e2e.${Date.now()}@visitigamedia.com`,
        password: gudangBdg.password,
        role: Role.GUDANG,
        branch: 'JAKARTA',
        twoFactorEnabled: true,
      },
    });
    tempJktUserId = tempJktUser.id;

    gudangHomeBranch = gudangBdg.branch;
    gudangBdgToken = signAccessToken(gudangBdg);
    gudangJktToken = signAccessToken(tempJktUser);
    picToken = signAccessToken(picUser);

    const tempSite = await prisma.videotronSite.create({
      data: {
        name: `Videotron Uji Manifest E2E ${Date.now()}`,
        location: 'Jl. Asia Afrika, Bandung',
        latitude: -6.9211,
        longitude: 107.6095,
      },
    });
    tempSiteId = tempSite.id;
  });

  afterAll(async () => {
    if (createdUnitIds.length > 0) {
      await prisma.projectManifest.deleteMany({
        where: { unitId: { in: createdUnitIds } },
      });
      await prisma.inventoryUnit.updateMany({
        where: { id: { in: createdUnitIds } },
        data: { parentHardcaseId: null },
      });
      await prisma.inventoryUnit.deleteMany({
        where: { id: { in: createdUnitIds } },
      });
    }

    const skuIds = [tempBdgCabinetSkuId, tempJktModuleSkuId].filter(
      (id): id is string => Boolean(id),
    );
    if (skuIds.length > 0) {
      await prisma.stockMovement.deleteMany({
        where: { itemId: { in: skuIds } },
      });
      await prisma.inventoryItem.deleteMany({
        where: { id: { in: skuIds } },
      });
    }

    if (tempSiteId) {
      await prisma.videotronSite
        .delete({ where: { id: tempSiteId } })
        .catch(() => undefined);
    }

    if (tempJktUserId) {
      await prisma.user
        .delete({ where: { id: tempJktUserId } })
        .catch(() => undefined);
    }

    await app.close();
  });

  it('1. Batch generates unique barcodes per unit, syncs SKU stock, and enforces Cross-Branch Read-Only RBAC', async () => {
    const skuResBdg = await request(app.getHttpServer())
      .post('/warehouse/items')
      .set('Authorization', `Bearer ${gudangBdgToken}`)
      .send({
        sku: `E2E-CAB-BDG-${Date.now()}`,
        name: 'Kabinet Diecast 960x960 Bandung',
        category: 'SPAREPART_ASSET',
        availableStock: 0,
        installedStock: 0,
      })
      .expect(201);
    tempBdgCabinetSkuId = skuResBdg.body.id;

    const skuResJkt = await request(app.getHttpServer())
      .post('/warehouse/items')
      .set('Authorization', `Bearer ${gudangJktToken}`)
      .send({
        sku: `E2E-MOD-JKT-${Date.now()}`,
        name: 'Processor Novastar VX1000 Jakarta',
        category: 'SPAREPART_ASSET',
        availableStock: 0,
        installedStock: 0,
      })
      .expect(201);
    tempJktModuleSkuId = skuResJkt.body.id;

    // GUDANG Bandung CAN read Jakarta items (Cross-Branch Read-Only)
    const crossReadRes = await request(app.getHttpServer())
      .get('/warehouse/items?branch=JAKARTA')
      .set('Authorization', `Bearer ${gudangBdgToken}`)
      .expect(200);
    expect(
      (crossReadRes.body as Array<{ id: string }>).some(
        (item) => item.id === tempJktModuleSkuId,
      ),
    ).toBe(true);

    // GUDANG Bandung CANNOT mutate / create batch unit in JAKARTA (403 Forbidden)
    await request(app.getHttpServer())
      .post('/warehouse/units/batch')
      .set('Authorization', `Bearer ${gudangBdgToken}`)
      .send({
        name: 'Unit Ilegal Lintas Cabang',
        unitType: 'PROCESSOR',
        quantity: 1,
        branch: 'JAKARTA',
      })
      .expect(403);

    // Create 1 Hardcase 6-slot in BANDUNG
    const hcRes = await request(app.getHttpServer())
      .post('/warehouse/units/batch')
      .set('Authorization', `Bearer ${gudangBdgToken}`)
      .send({
        name: 'Hardcase 6-Slot Rental P3.9',
        unitType: 'HARDCASE',
        quantity: 1,
        capacity: 6,
        serialPrefix: 'HC-E2E',
      })
      .expect(201);
    expect(hcRes.body.units).toHaveLength(1);
    createdUnitIds.push(hcRes.body.units[0].id);

    // Create 7 Cabinets in BANDUNG linked to SKU -> syncItemStock should set availableStock = 7
    const cabRes = await request(app.getHttpServer())
      .post('/warehouse/units/batch')
      .set('Authorization', `Bearer ${gudangBdgToken}`)
      .send({
        name: 'Kabinet 960x960 P3.9',
        unitType: 'CABINET',
        quantity: 7,
        itemId: tempBdgCabinetSkuId,
        serialPrefix: 'CAB-E2E',
      })
      .expect(201);
    expect(cabRes.body.units).toHaveLength(7);
    for (const u of cabRes.body.units) createdUnitIds.push(u.id);

    const uniqueCodes = new Set(
      (cabRes.body.units as Array<{ barcodeUid: string }>).map(
        (u) => u.barcodeUid,
      ),
    );
    expect(uniqueCodes.size).toBe(7);

    const updatedSkuBdg = await request(app.getHttpServer())
      .get(`/warehouse/items/${tempBdgCabinetSkuId}`)
      .set('Authorization', `Bearer ${gudangBdgToken}`)
      .expect(200);
    expect(updatedSkuBdg.body.availableStock).toBe(7);

    // Create 1 Processor in JAKARTA linked to Jakarta SKU
    const jktProcRes = await request(app.getHttpServer())
      .post('/warehouse/units/batch')
      .set('Authorization', `Bearer ${gudangJktToken}`)
      .send({
        name: 'Processor Novastar VX1000 #1',
        unitType: 'PROCESSOR',
        quantity: 1,
        itemId: tempJktModuleSkuId,
        serialPrefix: 'PRC-E2E',
      })
      .expect(201);
    expect(jktProcRes.body.units).toHaveLength(1);
    createdUnitIds.push(jktProcRes.body.units[0].id);

    // GUDANG Bandung CAN read units in JAKARTA (Cross-Branch Read-Only)
    const jktUnitsRead = await request(app.getHttpServer())
      .get('/warehouse/units?branch=JAKARTA')
      .set('Authorization', `Bearer ${gudangBdgToken}`)
      .expect(200);
    expect(
      (jktUnitsRead.body as Array<{ barcodeUid: string }>).some(
        (u) => u.barcodeUid === jktProcRes.body.units[0].barcodeUid,
      ),
    ).toBe(true);
  });

  it('2. Packs 4 Cabinets into 6-Slot Hardcase (PARTIAL), blocks >6 capacity overflow, and supports unpack', async () => {
    const unitsRes = await request(app.getHttpServer())
      .get(`/warehouse/units?branch=${gudangHomeBranch}`)
      .set('Authorization', `Bearer ${gudangBdgToken}`)
      .expect(200);
    const allBdg = unitsRes.body as Array<{
      id: string;
      barcodeUid: string;
      unitType: string;
    }>;
    const hardcase = allBdg.find(
      (u) => u.unitType === 'HARDCASE' && createdUnitIds.includes(u.id),
    )!;
    const cabinets = allBdg.filter(
      (u) => u.unitType === 'CABINET' && createdUnitIds.includes(u.id),
    );

    // Attempting to pack all 7 cabinets into a 6-slot hardcase -> 400 Bad Request
    await request(app.getHttpServer())
      .post('/warehouse/units/pack')
      .set('Authorization', `Bearer ${gudangBdgToken}`)
      .send({
        hardcaseBarcode: hardcase.barcodeUid,
        cabinetBarcodes: cabinets.map((c) => c.barcodeUid),
      })
      .expect(400);

    // Pack 4 cabinets -> PARTIAL (4/6)
    const packRes = await request(app.getHttpServer())
      .post('/warehouse/units/pack')
      .set('Authorization', `Bearer ${gudangBdgToken}`)
      .send({
        hardcaseBarcode: hardcase.barcodeUid,
        cabinetBarcodes: cabinets.slice(0, 4).map((c) => c.barcodeUid),
      })
      .expect(201);
    expect(packRes.body.fillStatus).toBe('PARTIAL');
    expect(packRes.body.childCabinets).toHaveLength(4);

    // Unpack 1 cabinet -> 3/6, then pack it back -> 4/6
    const unpackRes = await request(app.getHttpServer())
      .post('/warehouse/units/unpack')
      .set('Authorization', `Bearer ${gudangBdgToken}`)
      .send({ cabinetBarcode: cabinets[3].barcodeUid })
      .expect(201);
    expect(unpackRes.body.parentHardcaseId).toBeNull();

    await request(app.getHttpServer())
      .post('/warehouse/units/pack')
      .set('Authorization', `Bearer ${gudangBdgToken}`)
      .send({
        hardcaseBarcode: hardcase.barcodeUid,
        cabinetBarcodes: [cabinets[3].barcodeUid],
      })
      .expect(201);
  });

  it('3. Cascades Hardcase Outbound Scan to Site, shows multi-branch manifest on NOC Map, blocks double-deploy, and restores on Return Scan', async () => {
    const unitsAllRes = await request(app.getHttpServer())
      .get('/warehouse/units')
      .set('Authorization', `Bearer ${gudangBdgToken}`)
      .expect(200);
    const units = unitsAllRes.body as Array<{
      id: string;
      barcodeUid: string;
      unitType: string;
      branch: string;
    }>;

    const hardcase = units.find(
      (u) => u.unitType === 'HARDCASE' && createdUnitIds.includes(u.id),
    )!;
    const jktProc = units.find(
      (u) => u.unitType === 'PROCESSOR' && createdUnitIds.includes(u.id),
    )!;

    // Outbound Scan Hardcase from BANDUNG (auto-cascades to its 4 packed Cabinets)
    const outBdgRes = await request(app.getHttpServer())
      .post('/warehouse/manifests/outbound')
      .set('Authorization', `Bearer ${gudangBdgToken}`)
      .send({
        siteId: tempSiteId,
        barcodes: [hardcase.barcodeUid],
        conditionNote: 'Kirim Hardcase + 4 Kabinet dari Gudang Bandung',
      })
      .expect(201);
    expect(outBdgRes.body.deployedCount).toBe(5);

    // Verify Bandung SKU stock deducted 7 -> 3 and installedStock 0 -> 4
    const skuAfterOut = await request(app.getHttpServer())
      .get(`/warehouse/items/${tempBdgCabinetSkuId}`)
      .set('Authorization', `Bearer ${gudangBdgToken}`)
      .expect(200);
    expect(skuAfterOut.body.availableStock).toBe(3);
    expect(skuAfterOut.body.installedStock).toBe(4);

    // Double-deploy Hardcase must fail with 409 Conflict
    await request(app.getHttpServer())
      .post('/warehouse/manifests/outbound')
      .set('Authorization', `Bearer ${gudangBdgToken}`)
      .send({
        siteId: tempSiteId,
        barcodes: [hardcase.barcodeUid],
      })
      .expect(409);

    // Outbound Scan Processor from JAKARTA to the SAME Videotron Site
    await request(app.getHttpServer())
      .post('/warehouse/manifests/outbound')
      .set('Authorization', `Bearer ${gudangJktToken}`)
      .send({
        siteId: tempSiteId,
        barcodes: [jktProc.barcodeUid],
        conditionNote: 'Processor bantuan dari Gudang Jakarta',
      })
      .expect(201);

    // PIC views Site Project Manifest on NOC Map endpoint -> sees BOTH BANDUNG and JAKARTA!
    const nocManifestRes = await request(app.getHttpServer())
      .get(`/noc/sites/${tempSiteId}/manifest`)
      .set('Authorization', `Bearer ${picToken}`)
      .expect(200);
    expect(nocManifestRes.body.totalUnits).toBe(6);
    expect(nocManifestRes.body.sourceBranches).toEqual(
      expect.arrayContaining([gudangHomeBranch, 'JAKARTA']),
    );
    expect(nocManifestRes.body.hardcases).toHaveLength(1);
    expect(nocManifestRes.body.hardcases[0].packedCabinets).toHaveLength(4);
    expect(nocManifestRes.body.standaloneUnits).toHaveLength(1);

    // Return Scan Hardcase to BANDUNG -> restores Hardcase + 4 packed Cabinets & SKU availableStock -> 7
    const returnBdgRes = await request(app.getHttpServer())
      .post('/warehouse/manifests/return')
      .set('Authorization', `Bearer ${gudangBdgToken}`)
      .send({
        barcodes: [hardcase.barcodeUid],
        conditionStatus: 'AVAILABLE',
        conditionNote: 'Project selesai - kembali normal',
      })
      .expect(201);
    expect(returnBdgRes.body.returnedCount).toBe(5);

    const skuAfterReturn = await request(app.getHttpServer())
      .get(`/warehouse/items/${tempBdgCabinetSkuId}`)
      .set('Authorization', `Bearer ${gudangBdgToken}`)
      .expect(200);
    expect(skuAfterReturn.body.availableStock).toBe(7);
    expect(skuAfterReturn.body.installedStock).toBe(0);

    // Return Processor to JAKARTA
    await request(app.getHttpServer())
      .post('/warehouse/manifests/return')
      .set('Authorization', `Bearer ${gudangJktToken}`)
      .send({
        barcodes: [jktProc.barcodeUid],
        conditionStatus: 'AVAILABLE',
      })
      .expect(201);

    // NOC manifest now empty (0 active units)
    const nocAfterReturn = await request(app.getHttpServer())
      .get(`/noc/sites/${tempSiteId}/manifest`)
      .set('Authorization', `Bearer ${picToken}`)
      .expect(200);
    expect(nocAfterReturn.body.totalUnits).toBe(0);
  });
});
