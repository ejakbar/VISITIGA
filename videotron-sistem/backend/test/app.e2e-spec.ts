import { Test, TestingModule } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { io, Socket } from 'socket.io-client';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/main';
import { PrismaService } from './../src/prisma/prisma.service';
import { RedisService } from './../src/redis/redis.module';

// Minimal valid 1x1 PNG binary buffer
const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

describe('VISITIGA MEDIA Phase 1 E2E (PRD v1.1 + Mandatory Email 2FA & Progressive Lockout)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let redis: RedisService;
  let serverUrl: string;
  let socketClient: Socket;

  let adminToken: string;
  let gudangToken: string;
  let picToken: string;
  let picUserId: string;

  // Track created IDs for clean teardown
  let createdOrderId: string | undefined;
  let createdServiceTicketId: string | undefined;
  let createdNocTicketId: string | undefined;
  let createdTestSiteId: string | undefined;
  let createdTestItemId: string | undefined;
  let createdLockoutUserId: string | undefined;

  function extractCookieValue(
    setCookieHeader: string[] | string | undefined,
    cookieName: string,
  ): string | undefined {
    const list = Array.isArray(setCookieHeader)
      ? setCookieHeader
      : setCookieHeader
        ? [setCookieHeader]
        : [];
    for (const entry of list) {
      if (entry.startsWith(`${cookieName}=`)) {
        const raw = entry.slice(cookieName.length + 1).split(';')[0];
        return decodeURIComponent(raw);
      }
    }
    return undefined;
  }

  async function loginWithMandatoryEmail2FA(
    username: string,
    password: string,
  ) {
    const step1 = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username, password })
      .expect(200);

    expect(step1.body.requiresTwoFactor).toBe(true);
    expect(step1.body.method).toBe('EMAIL_OTP');
    expect(typeof step1.body.tempToken).toBe('string');

    const user = await prisma.user.findFirstOrThrow({
      where: { OR: [{ username }, { email: username }] },
    });

    const devOtp = await redis.get(`dev:otp:${user.id}`);
    expect(devOtp).toMatch(/^\d{6}$/);

    const step2 = await request(app.getHttpServer())
      .post('/auth/2fa/verify')
      .send({
        tempToken: step1.body.tempToken,
        otpCode: devOtp,
      })
      .expect(200);

    const accessToken = extractCookieValue(
      step2.headers['set-cookie'],
      'visitiga_access_token',
    );
    const refreshToken = extractCookieValue(
      step2.headers['set-cookie'],
      'visitiga_refresh_token',
    );
    expect(typeof accessToken).toBe('string');
    return {
      ...step2.body,
      accessToken: accessToken!,
      refreshToken: refreshToken!,
      cookies: step2.headers['set-cookie'],
    };
  }

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.listen(0);

    prisma = app.get(PrismaService);
    redis = app.get(RedisService);

    const address = app.getHttpServer().address();
    const port = typeof address === 'object' && address ? address.port : 4000;
    serverUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    if (createdServiceTicketId) {
      await prisma.stockMovement.deleteMany({
        where: { ticketId: createdServiceTicketId },
      });
      await prisma.ticket
        .delete({ where: { id: createdServiceTicketId } })
        .catch(() => undefined);
    }
    if (createdOrderId) {
      await prisma.serviceOrder
        .delete({ where: { id: createdOrderId } })
        .catch(() => undefined);
    }
    if (createdNocTicketId) {
      await prisma.ticket
        .delete({ where: { id: createdNocTicketId } })
        .catch(() => undefined);
    }
    if (createdTestSiteId) {
      await prisma.videotronSite
        .delete({ where: { id: createdTestSiteId } })
        .catch(() => undefined);
    }
    if (createdTestItemId) {
      await prisma.stockMovement.deleteMany({
        where: { itemId: createdTestItemId },
      });
      await prisma.inventoryItem
        .delete({ where: { id: createdTestItemId } })
        .catch(() => undefined);
    }
    if (createdLockoutUserId) {
      await prisma.user
        .delete({ where: { id: createdLockoutUserId } })
        .catch(() => undefined);
    }

    if (socketClient?.connected) {
      socketClient.disconnect();
    }
    await app.close();
  });

  it('1. Public health & Company Profile CMS endpoints work without auth (FR-01)', async () => {
    await request(app.getHttpServer()).get('/health').expect(200);

    const cmsRes = await request(app.getHttpServer())
      .get('/cms/landing')
      .expect(200);

    expect(Array.isArray(cmsRes.body.sections)).toBe(true);
    expect(cmsRes.body.sections.length).toBeGreaterThanOrEqual(4);
    expect(Array.isArray(cmsRes.body.portfolios)).toBe(true);
  });

  it('2. Enforces Mandatory Email OTP 2FA, Resend Cooldown, Single-Use OTP & Refresh Token for ALL roles', async () => {
    // Step 1 Admin Login -> requires 2FA, does NOT leak accessToken prematurely
    const step1Admin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'admin', password: 'admin123' })
      .expect(200);

    expect(step1Admin.body.requiresTwoFactor).toBe(true);
    expect(step1Admin.body.accessToken).toBeUndefined();

    // Resend immediately within 60s cooldown -> 429 Too Many Requests
    await request(app.getHttpServer())
      .post('/auth/2fa/resend')
      .send({ tempToken: step1Admin.body.tempToken })
      .expect(429);

    const adminUser = await prisma.user.findUniqueOrThrow({
      where: { username: 'admin' },
    });
    const adminOtp = await redis.get(`dev:otp:${adminUser.id}`);

    // Wrong OTP -> 401 Unauthorized
    await request(app.getHttpServer())
      .post('/auth/2fa/verify')
      .send({
        tempToken: step1Admin.body.tempToken,
        otpCode: adminOtp === '000000' ? '111111' : '000000',
      })
      .expect(401);

    // Valid OTP -> issues 24h accessToken + 7d refreshToken & resets failedLoginAttempts
    const verifyAdmin = await request(app.getHttpServer())
      .post('/auth/2fa/verify')
      .send({
        tempToken: step1Admin.body.tempToken,
        otpCode: adminOtp,
      })
      .expect(200);

    expect(verifyAdmin.body.user.role).toBe('ADMIN');

    // Reusing the exact same OTP & tempToken -> 401 (single-use OTP enforced)
    await request(app.getHttpServer())
      .post('/auth/2fa/verify')
      .send({
        tempToken: step1Admin.body.tempToken,
        otpCode: adminOtp,
      })
      .expect(401);

    // Refresh token rotation via HttpOnly cookie
    const verifyCookies = verifyAdmin.headers['set-cookie'];
    const refreshRes = await request(app.getHttpServer())
      .post('/auth/refresh')
      .set('Cookie', verifyCookies)
      .send({})
      .expect(200);
    adminToken =
      extractCookieValue(
        refreshRes.headers['set-cookie'],
        'visitiga_access_token',
      ) ?? '';
    expect(adminToken.length).toBeGreaterThan(10);

    socketClient = io(serverUrl, {
      auth: { token: adminToken },
      transports: ['websocket'],
    });
    await new Promise<void>((resolve) => {
      socketClient.on('connect', () => resolve());
    });

    // Login GUDANG & PIC via 2-step Email OTP
    const gudangAuth = await loginWithMandatoryEmail2FA('gudang', 'gudang123');
    gudangToken = gudangAuth.accessToken;

    const picAuth = await loginWithMandatoryEmail2FA(
      'ejakbarr14',
      'rahasia123',
    );
    picToken = picAuth.accessToken;
    picUserId = picAuth.user.id;

    // RBAC check: PIC cannot create CMS sections (403 Forbidden)
    await request(app.getHttpServer())
      .post('/cms/sections')
      .set('Authorization', `Bearer ${picToken}`)
      .send({ sectionKey: 'FORBIDDEN_TEST', title: 'Should Fail' })
      .expect(403);
  });

  it('3. Enforces Progressive Login Lockout (5x->5m, 8x->15m, 10x+->60m) & Admin Unlock', async () => {
    const createUserRes = await request(app.getHttpServer())
      .post('/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Teknisi Uji Lockout',
        username: 'lockout_tester',
        email: 'lockout.tester@visitigamedia.com',
        password: 'PasswordBenar123',
        role: 'PIC',
      })
      .expect(201);

    createdLockoutUserId = createUserRes.body.id;

    // Attempts 1..4 -> 401 Unauthorized
    for (let i = 1; i <= 4; i++) {
      const failRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ username: 'lockout_tester', password: 'SalahPassword' })
        .expect(401);
      expect(failRes.body.failedAttempts).toBe(i);
    }

    // Attempt 5 -> 429 Too Many Requests (5 minutes = ~300s lock)
    const lock5Res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'lockout_tester', password: 'SalahPassword' })
      .expect(429);
    expect(lock5Res.body.failedAttempts).toBe(5);
    expect(lock5Res.body.retryAfterSeconds).toBeGreaterThan(240);
    expect(lock5Res.body.retryAfterSeconds).toBeLessThanOrEqual(300);

    // Even CORRECT password while locked MUST be rejected with 429!
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'lockout_tester', password: 'PasswordBenar123' })
      .expect(429);

    // Fast-forward 5m lock expiry in DB -> test escalation to Tier 2 (8x -> 15m = ~900s)
    await prisma.user.update({
      where: { id: createdLockoutUserId },
      data: { lockedUntil: new Date(Date.now() - 1000) },
    });

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'lockout_tester', password: 'SalahPassword' })
      .expect(401); // attempt 6
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'lockout_tester', password: 'SalahPassword' })
      .expect(401); // attempt 7

    const lock8Res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'lockout_tester', password: 'SalahPassword' })
      .expect(429); // attempt 8 -> 15 minutes lock
    expect(lock8Res.body.failedAttempts).toBe(8);
    expect(lock8Res.body.retryAfterSeconds).toBeGreaterThan(840);
    expect(lock8Res.body.retryAfterSeconds).toBeLessThanOrEqual(900);

    // Fast-forward 15m lock expiry in DB -> test escalation to Tier 3 (10x+ -> 60m = ~3600s)
    await prisma.user.update({
      where: { id: createdLockoutUserId },
      data: { lockedUntil: new Date(Date.now() - 1000) },
    });

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'lockout_tester', password: 'SalahPassword' })
      .expect(401); // attempt 9

    const lock10Res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'lockout_tester', password: 'SalahPassword' })
      .expect(429); // attempt 10 -> 60 minutes lock
    expect(lock10Res.body.failedAttempts).toBe(10);
    expect(lock10Res.body.retryAfterSeconds).toBeGreaterThan(3500);
    expect(lock10Res.body.retryAfterSeconds).toBeLessThanOrEqual(3600);

    // Admin unlocks locked user via PATCH /users/:id/unlock -> user can log in immediately!
    const unlockRes = await request(app.getHttpServer())
      .patch(`/users/${createdLockoutUserId}/unlock`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(unlockRes.body.user.failedLoginAttempts).toBe(0);
    expect(unlockRes.body.user.lockedUntil).toBeNull();

    const recoveredSession = await loginWithMandatoryEmail2FA(
      'lockout_tester',
      'PasswordBenar123',
    );
    expect(recoveredSession.user.username).toBe('lockout_tester');
  });

  it('4. End-to-End External Client Service Order -> Admin ACC -> Photo Proof -> Sparepart Deduction -> Completed (FR-02, FR-03, FR-09, FR-10)', async () => {
    const itemRes = await request(app.getHttpServer())
      .post('/warehouse/items')
      .set('Authorization', `Bearer ${gudangToken}`)
      .send({
        sku: 'TEST-MOD-E2E-01',
        name: 'Modul Uji E2E P4',
        category: 'SPAREPART_ASSET',
        availableStock: 10,
        installedStock: 50,
      })
      .expect(201);
    createdTestItemId = itemRes.body.id;
    expect(itemRes.body.minStockAlert).toBe(5);

    const wsPromise = new Promise<{ event: string }>((resolve) => {
      socketClient.once('serviceOrder.created', (payload) => resolve(payload));
    });

    const publicOrderRes = await request(app.getHttpServer())
      .post('/service-orders')
      .send({
        clientName: 'PT Maju Jaya Display',
        clientPhone: '081234567890',
        clientEmail: 'ops@majujaya.co.id',
        companyName: 'PT Maju Jaya',
        location: 'Semarang Simpang Lima',
        issueDescription: '2 kabinet kanan mati total setelah hujan deras',
      })
      .expect(201);

    createdOrderId = publicOrderRes.body.id;
    expect(publicOrderRes.body.status).toBe('PENDING');

    const wsEvent = await wsPromise;
    expect(wsEvent.event).toBe('serviceOrder.created');

    await request(app.getHttpServer())
      .patch(`/service-orders/${createdOrderId}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' })
      .expect(400);

    const reviewRes = await request(app.getHttpServer())
      .patch(`/service-orders/${createdOrderId}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'APPROVED',
        estimatedPrice: 4500000,
        picId: picUserId,
      })
      .expect(200);

    expect(reviewRes.body.status).toBe('APPROVED');
    expect(reviewRes.body.ticket.type).toBe('CLIENT_SERVICE');
    expect(reviewRes.body.ticket.status).toBe('OPEN');
    createdServiceTicketId = reviewRes.body.ticket.id;

    await request(app.getHttpServer())
      .patch(`/service-orders/${createdOrderId}/complete`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);

    await request(app.getHttpServer())
      .post('/uploads/photo')
      .set('Authorization', `Bearer ${picToken}`)
      .attach('file', Buffer.from('not an image'), {
        filename: 'malware.txt',
        contentType: 'text/plain',
      })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`/tickets/${createdServiceTicketId}/start`)
      .set('Authorization', `Bearer ${picToken}`)
      .send({})
      .expect(400);

    const startRes = await request(app.getHttpServer())
      .patch(`/tickets/${createdServiceTicketId}/start`)
      .set('Authorization', `Bearer ${picToken}`)
      .attach('photo', TINY_PNG_BUFFER, {
        filename: 'bukti-masalah.png',
        contentType: 'image/png',
      })
      .expect(200);

    expect(startRes.body.status).toBe('IN_PROGRESS');
    expect(startRes.body.problemPhotoUrl).toContain('/uploads/tickets/');

    const partRes = await request(app.getHttpServer())
      .post(`/tickets/${createdServiceTicketId}/spareparts`)
      .set('Authorization', `Bearer ${picToken}`)
      .send({
        itemId: createdTestItemId,
        quantity: 3,
        notes: 'Penggantian 3 modul P4 rusak air',
      })
      .expect(201);

    expect(partRes.body.inventoryItem.availableStock).toBe(7);
    expect(partRes.body.movement.type).toBe('SERVICE_PART_OUT');

    await request(app.getHttpServer())
      .patch(`/tickets/${createdServiceTicketId}/resolve`)
      .set('Authorization', `Bearer ${picToken}`)
      .send({})
      .expect(400);

    const resolveRes = await request(app.getHttpServer())
      .patch(`/tickets/${createdServiceTicketId}/resolve`)
      .set('Authorization', `Bearer ${picToken}`)
      .field('resolutionNotes', 'Modul diganti & layar menyala normal')
      .attach('photo', TINY_PNG_BUFFER, {
        filename: 'bukti-pulih.png',
        contentType: 'image/png',
      })
      .expect(200);

    expect(resolveRes.body.status).toBe('RESOLVED');
    expect(resolveRes.body.resolvedPhotoUrl).toContain('/uploads/tickets/');

    const completeRes = await request(app.getHttpServer())
      .patch(`/service-orders/${createdOrderId}/complete`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(completeRes.body.status).toBe('COMPLETED');
  });

  it('5. NOC Site Monitoring, RustDesk/MediaMTX URLs & Auto Site Status Sync on Ticket Lifecycle (FR-06 s/d FR-10)', async () => {
    const siteRes = await request(app.getHttpServer())
      .post('/noc/sites')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Videotron Uji E2E Malioboro',
        location: 'Jl. Malioboro, Yogyakarta',
        latitude: -7.7926,
        longitude: 110.3658,
        cctvUrl: 'rtsp://mediamtx:8554/site-malioboro',
        rustdeskId: '998877665',
      })
      .expect(201);

    createdTestSiteId = siteRes.body.id;
    expect(siteRes.body.status).toBe('NORMAL');
    expect(siteRes.body.rustdeskUri).toBe('rustdesk://998877665');
    expect(siteRes.body.streamUrls.webrtcUrl).toContain('/site-malioboro');
    expect(siteRes.body.streamUrls.hlsUrl).toContain(
      '/site-malioboro/index.m3u8',
    );

    await request(app.getHttpServer())
      .post('/tickets')
      .set('Authorization', `Bearer ${picToken}`)
      .send({
        title: 'Layar Blank Sebagian',
        description: 'Kabinet tengah gelap pada pantauan CCTV',
        siteId: createdTestSiteId,
      })
      .expect(400);

    const nocTicketRes = await request(app.getHttpServer())
      .post('/tickets')
      .set('Authorization', `Bearer ${picToken}`)
      .field('title', 'Layar Blank Sebagian')
      .field('description', 'Kabinet tengah gelap pada pantauan CCTV')
      .field('siteId', createdTestSiteId!)
      .attach('photo', TINY_PNG_BUFFER, {
        filename: 'noc-problem.png',
        contentType: 'image/png',
      })
      .expect(201);

    createdNocTicketId = nocTicketRes.body.id;
    expect(nocTicketRes.body.status).toBe('IN_PROGRESS');
    expect(nocTicketRes.body.site.status).toBe('NEEDS_ATTENTION');

    const nocResolveRes = await request(app.getHttpServer())
      .patch(`/tickets/${createdNocTicketId}/resolve`)
      .set('Authorization', `Bearer ${picToken}`)
      .attach('photo', TINY_PNG_BUFFER, {
        filename: 'noc-resolved.png',
        contentType: 'image/png',
      })
      .expect(200);

    expect(nocResolveRes.body.status).toBe('RESOLVED');
    expect(nocResolveRes.body.site.status).toBe('NORMAL');
  });

  it('6. Warehouse Stock Opname & Monthly .xlsx / .pdf Report Exports (FR-04, FR-05, FR-11)', async () => {
    await request(app.getHttpServer())
      .post('/warehouse/opname')
      .set('Authorization', `Bearer ${gudangToken}`)
      .send({
        itemId: createdTestItemId,
        physicalCount: 4,
      })
      .expect(400);

    const opnameRes = await request(app.getHttpServer())
      .post('/warehouse/opname')
      .set('Authorization', `Bearer ${gudangToken}`)
      .send({
        itemId: createdTestItemId,
        physicalCount: 4,
        discrepancyType: 'WEEKLY_OPNAME',
        notes: 'Selisih audit mingguan',
      })
      .expect(201);

    expect(opnameRes.body.item.availableStock).toBe(4);
    expect(opnameRes.body.item.isLowStock).toBe(true);
    expect(opnameRes.body.item.lastOpnameAt).toBeTruthy();

    const excelRes = await request(app.getHttpServer())
      .get('/warehouse/reports/monthly/excel')
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);

    expect(excelRes.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect((excelRes.body as Buffer).subarray(0, 2).toString()).toBe('PK');

    const pdfRes = await request(app.getHttpServer())
      .get('/warehouse/reports/monthly/pdf')
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);

    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect((pdfRes.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
  });
});
