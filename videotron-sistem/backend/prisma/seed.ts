import {
  ItemCategory,
  PrismaClient,
  Role,
  SiteStatus,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  const saltRounds = 10;

  // 0. Seed Initial Branch Offices
  const initialBranches = [
    {
      code: 'BANDUNG',
      name: 'Bandung (Pusat)',
      city: 'Bandung, Jawa Barat',
      address: 'Jl. Setra Dago Barat No.9 Antapani, Bandung, Jawa Barat 40291',
      latitude: -6.9175,
      longitude: 107.6191,
      isHeadOffice: true,
      isActive: true,
    },
    {
      code: 'JAKARTA',
      name: 'Jakarta',
      city: 'Jakarta Pusat, DKI Jakarta',
      address: 'Koridor Gatot Subroto & Hub Logistik Halim, Jakarta',
      latitude: -6.1944,
      longitude: 106.8229,
      isHeadOffice: false,
      isActive: true,
    },
    {
      code: 'YOGYAKARTA',
      name: 'Yogyakarta',
      city: 'Yogyakarta, DIY',
      address: 'Kantor Perwakilan & Armada Mobile Jateng-DIY',
      latitude: -7.7956,
      longitude: 110.3695,
      isHeadOffice: false,
      isActive: true,
    },
    {
      code: 'SURABAYA',
      name: 'Surabaya',
      city: 'Surabaya, Jawa Timur',
      address: 'Kantor Perwakilan Area Jawa Timur & Bali',
      latitude: -7.2575,
      longitude: 112.7521,
      isHeadOffice: false,
      isActive: true,
    },
  ];

  for (const b of initialBranches) {
    await prisma.branchOffice.upsert({
      where: { code: b.code },
      update: {},
      create: b,
    });
  }

  // 1. Seed Users (Preserving prototype PIC account + Default RBAC Accounts)
  const [
    ejakbarPassword,
    superAdminPassword,
    adminPassword,
    gudangPassword,
    picPassword,
  ] = await Promise.all([
    bcrypt.hash('rahasia123', saltRounds),
    bcrypt.hash('superadmin123', saltRounds),
    bcrypt.hash('admin123', saltRounds),
    bcrypt.hash('gudang123', saltRounds),
    bcrypt.hash('pic123', saltRounds),
  ]);

  await prisma.user.upsert({
    where: { username: 'superadmin' },
    update: {
      name: 'Super Administrator',
      email: 'superadmin@visitigamedia.com',
      password: superAdminPassword,
      role: Role.SUPER_ADMIN,
      twoFactorEnabled: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
    create: {
      name: 'Super Administrator',
      username: 'superadmin',
      email: 'superadmin@visitigamedia.com',
      password: superAdminPassword,
      role: Role.SUPER_ADMIN,
      twoFactorEnabled: true,
    },
  });

  await prisma.user.upsert({
    where: { username: 'ejakbarr14' },
    update: {
      name: 'Fahreza Akbar Maulana',
      email: 'fahreza@visitigamedia.com',
      password: ejakbarPassword,
      role: Role.PIC,
      twoFactorEnabled: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
    create: {
      id: 'a06bb098-a891-40b1-9fbc-e8dd707f96a2',
      name: 'Fahreza Akbar Maulana',
      username: 'ejakbarr14',
      email: 'fahreza@visitigamedia.com',
      password: ejakbarPassword,
      role: Role.PIC,
      twoFactorEnabled: true,
    },
  });

  await prisma.user.upsert({
    where: { username: 'admin' },
    update: {
      name: 'Admin CMS & Servis',
      email: 'admin@visitigamedia.com',
      password: adminPassword,
      role: Role.ADMIN,
      twoFactorEnabled: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
    create: {
      name: 'Admin CMS & Servis',
      username: 'admin',
      email: 'admin@visitigamedia.com',
      password: adminPassword,
      role: Role.ADMIN,
      twoFactorEnabled: true,
    },
  });

  await prisma.user.upsert({
    where: { username: 'gudang' },
    update: {
      name: 'Staff Gudang Utama',
      email: 'gudang@visitigamedia.com',
      password: gudangPassword,
      role: Role.GUDANG,
      twoFactorEnabled: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
    create: {
      name: 'Staff Gudang Utama',
      username: 'gudang',
      email: 'gudang@visitigamedia.com',
      password: gudangPassword,
      role: Role.GUDANG,
      twoFactorEnabled: true,
    },
  });

  await prisma.user.upsert({
    where: { username: 'pic' },
    update: {
      name: 'Operator NOC & Teknisi',
      email: 'pic@visitigamedia.com',
      password: picPassword,
      role: Role.PIC,
      twoFactorEnabled: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
    create: {
      name: 'Operator NOC & Teknisi',
      username: 'pic',
      email: 'pic@visitigamedia.com',
      password: picPassword,
      role: Role.PIC,
      twoFactorEnabled: true,
    },
  });

  // 2. Seed Dynamic Company Profile CMS (FR-01)
  const cmsSections = [
    {
      sectionKey: 'HERO',
      title: 'VISITIGA MEDIA — Solusi Integrasi Videotron & NOC Terpadu',
      subtitle:
        'Spesialis Instalasi, Pemeliharaan, dan Pemantauan Real-Time Layar LED Videotron Seluruh Indonesia',
      body: 'Kami memastikan tampilan visual luar ruang dan dalam ruang beroperasi prima 24/7 dengan dukungan Network Operations Center (NOC) berbasis verifikasi visual langsung dan teknisi berpengalaman.',
      mediaUrl: '/uploads/cms/hero-videotron.jpg',
    },
    {
      sectionKey: 'ABOUT',
      title: 'Tentang VISITIGA MEDIA',
      subtitle: 'Mitra Operasional & Maintenance LED Display Profesional',
      body: 'VISITIGA MEDIA mengintegrasikan layanan perawatan klien eksternal, manajemen suku cadang terukur, dan pusat kendali NOC real-time dengan doktrin verifikasi visual langsung.',
      mediaUrl: null,
    },
    {
      sectionKey: 'SERVICES',
      title: 'Layanan Unggulan Kami',
      subtitle: 'Perawatan Berkala, Perbaikan Darurat, & Kalibrasi Modul LED',
      body: 'Penggantian modul LED P2.5/P4/P8/P10, perbaikan Power Supply & Receiving Card, audit kelistrikan panel, serta pemantauan NOC terpusat.',
      mediaUrl: null,
    },
    {
      sectionKey: 'CONTACT',
      title: 'Hubungi Tim Teknis Kami',
      subtitle: 'Siap Melayani Kebutuhan Servis & Maintenance Videotron Anda',
      body: 'Ajukan permohonan servis langsung melalui formulir online kami untuk mendapatkan estimasi biaya dan jadwal kunjungan teknisi resmi.',
      mediaUrl: null,
    },
  ];

  for (const section of cmsSections) {
    await prisma.landingContent.upsert({
      where: { sectionKey: section.sectionKey },
      update: section,
      create: section,
    });
  }

  const portfolioCount = await prisma.portfolioProject.count();
  if (portfolioCount === 0) {
    await prisma.portfolioProject.createMany({
      data: [
        {
          title: 'The Edge Bali – LED Lighting Indoor & Outdoor',
          category: 'Outdoor Media',
          sectorLabel: 'HOSPITALITY & RESORT',
          specBadge: 'LED P3.9 / Ambient IP65',
          clientName: 'The Edge Bali',
          location: 'Uluwatu, Bali',
          description:
            'Pemasangan dan integrasi sistem LED display outdoor tahan cuaca IP65 serta pencahayaan arsitektural kawasan resor mewah.',
          imageUrl: '/figma/hero-slide-1.png',
          isFeatured: true,
          displayOrder: 1,
          completedAt: new Date('2025-11-10'),
        },
        {
          title:
            'The Edge Bali – LED Lighting Indoor & Outdoor (Lounge & Ballroom)',
          category: 'Indoor Media',
          sectorLabel: 'BALLROOM & ACOUSTIC',
          specBadge: 'Fine Pitch & DMX System',
          clientName: 'The Edge Bali',
          location: 'Uluwatu, Bali',
          description:
            'Integrasi layar LED fine pitch dalam ruang bersama sistem pencahayaan DMX dan tata suara akustik ballroom.',
          imageUrl: '/figma/about-photo-2.png',
          isFeatured: false,
          displayOrder: 2,
          completedAt: new Date('2025-12-05'),
        },
        {
          title: 'British School Jakarta – Field & Auditorium LED Lighting',
          category: 'Outdoor Media',
          sectorLabel: 'EDUCATION & SPORTS ARENA',
          specBadge: 'High Mast LED & Screen',
          clientName: 'British School Jakarta',
          location: 'Tangerang Selatan',
          description:
            'Instalasi videotron stadion olahraga dan sistem visual auditorium bertaraf internasional dengan kendali kecerahan otomatis.',
          imageUrl: '/figma/hero-slide-3.png',
          isFeatured: true,
          displayOrder: 3,
          completedAt: new Date('2026-02-18'),
        },
        {
          title: 'Bank BPD DIY — Fine Pitch Lobby Screen',
          category: 'Indoor Media',
          sectorLabel: 'CORPORATE INDOOR',
          specBadge: 'Fine Pitch LED P1.8',
          clientName: 'Bank BPD DIY',
          location: 'Yogyakarta',
          description:
            'Implementasi layar informasi korporat fine pitch beresolusi tinggi pada area lobi utama perbankan daerah.',
          imageUrl: '/figma/hero-slide-2.png',
          isFeatured: true,
          displayOrder: 4,
          completedAt: new Date('2026-04-12'),
        },
        {
          title: 'Sudirman Architectural Lightbox & Display Corridor',
          category: 'Conventional Media',
          sectorLabel: 'COMMERCIAL CORRIDOR',
          specBadge: 'Backlit Static Lightbox',
          clientName: 'Kawasan Bisnis Sudirman',
          location: 'Jakarta Pusat',
          description:
            'Pengadaan media koridor komersial backlit static lightbox presisi tinggi di jalur utama kawasan bisnis Jakarta.',
          imageUrl: '/figma/about-photo-1.png',
          isFeatured: false,
          displayOrder: 5,
          completedAt: new Date('2026-06-20'),
        },
        {
          title: 'Paskal 23 Bandung – Atrium Stage Multimedia LED',
          category: 'LED Rental',
          sectorLabel: 'EXHIBITION & ATRIUM',
          specBadge: 'Modular Stage Cabinet',
          clientName: 'Paskal 23 Bandung',
          location: 'Bandung, Jawa Barat',
          description:
            'Penyediaan kabinet LED modular panggung pameran atrium dengan perakitan cepat dan refresh rate tinggi untuk event multimedia.',
          imageUrl: '/figma/about-photo-3.png',
          isFeatured: false,
          displayOrder: 6,
          completedAt: new Date('2026-09-15'),
        },
      ],
    });
  }

  // 3. Seed Warehouse Sub-Categories & Inventory Items (FR-03, FR-11)
  const subModuleP4 = await prisma.warehouseSubCategory.upsert({
    where: { name: 'LED Module P4 Outdoor' },
    update: { minStockPercent: 10.0 },
    create: { name: 'LED Module P4 Outdoor', minStockPercent: 10.0 },
  });

  const subPsu = await prisma.warehouseSubCategory.upsert({
    where: { name: 'Power Supply 5V 40A' },
    update: { minStockPercent: 15.0 },
    create: { name: 'Power Supply 5V 40A', minStockPercent: 15.0 },
  });

  const subRecCard = await prisma.warehouseSubCategory.upsert({
    where: { name: 'Receiving Card Novastar' },
    update: { minStockPercent: 10.0 },
    create: { name: 'Receiving Card Novastar', minStockPercent: 10.0 },
  });

  const initialItems = [
    {
      sku: 'MOD-P4-OUT-001',
      name: 'Modul LED P4 Outdoor SMD1921 320x160mm',
      category: ItemCategory.SPAREPART_ASSET,
      subCategoryId: subModuleP4.id,
      availableStock: 25,
      installedStock: 200, // minStockAlert = ceil(200 * 10%) = 20 -> Aman
      description: 'Modul utama layar videotron outdoor pitch 4mm tahan cuaca.',
    },
    {
      sku: 'PSU-5V40A-001',
      name: 'Power Supply Slim 5V 40A MeanWell',
      category: ItemCategory.SPAREPART_ASSET,
      subCategoryId: subPsu.id,
      availableStock: 8,
      installedStock: 80, // minStockAlert = ceil(80 * 15%) = 12 -> Low Stock Alert!
      description: 'Catu daya utama kabinet LED 200W.',
    },
    {
      sku: 'RCV-NOVA-MRV336',
      name: 'Novastar Receiving Card MRV336',
      category: ItemCategory.SPAREPART_ASSET,
      subCategoryId: subRecCard.id,
      availableStock: 6,
      installedStock: 40, // minStockAlert = ceil(40 * 10%) = 4 -> Aman
      description: 'Kartu penerima sinyal kontrol kabinet LED.',
    },
    {
      sku: 'TOOL-MULTI-FLK',
      name: 'Digital Multimeter & Tang Ampere Teknis',
      category: ItemCategory.TOOLS_EQUIPMENT,
      subCategoryId: null,
      availableStock: 5,
      installedStock: 0,
      description: 'Alat ukur kelistrikan operasional teknisi lapangan.',
    },
    {
      sku: 'CONS-CABLE-TIE',
      name: 'Cable Ties UV Resistant & Contact Cleaner Set',
      category: ItemCategory.CONSUMABLE,
      subCategoryId: null,
      availableStock: 50,
      installedStock: 0,
      description: 'Bahan habis pakai instalasi dan pembersihan konektor.',
    },
  ];

  for (const item of initialItems) {
    await prisma.inventoryItem.upsert({
      where: {
        sku_branch: {
          sku: item.sku,
          branch: 'BANDUNG',
        },
      },
      update: {},
      create: {
        ...item,
        branch: 'BANDUNG',
      },
    });
  }

  // 4. Seed NOC Videotron Sites (FR-06, FR-07, FR-08)
  const siteCount = await prisma.videotronSite.count();
  if (siteCount === 0) {
    await prisma.videotronSite.createMany({
      data: [
        {
          name: 'Videotron Bundaran HI Utara',
          location: 'Jl. M.H. Thamrin, Jakarta Pusat',
          latitude: -6.1944,
          longitude: 106.8229,
          status: SiteStatus.NORMAL,
          cctvUrl: 'rtsp://mediamtx:8554/site-bundaran-hi',
          rustdeskId: '182940511',
          lastPingAt: new Date(),
        },
        {
          name: 'Videotron Simpang Dago',
          location: 'Jl. Ir. H. Juanda, Bandung',
          latitude: -6.8989,
          longitude: 107.6128,
          status: SiteStatus.NEEDS_ATTENTION,
          cctvUrl: 'rtsp://mediamtx:8554/site-simpang-dago',
          rustdeskId: '492018334',
          lastPingAt: new Date(),
        },
        {
          name: 'Videotron Tugu Pahlawan',
          location: 'Jl. Pahlawan, Surabaya',
          latitude: -7.2458,
          longitude: 112.7378,
          status: SiteStatus.NORMAL,
          cctvUrl: 'rtsp://mediamtx:8554/site-tugu-pahlawan',
          rustdeskId: '773819204',
          lastPingAt: new Date(),
        },
      ],
    });
  }

  console.log('Seed PRD v1.1 berhasil dijalankan!');
}

main()
  .catch((err) => {
    console.error('Seed gagal:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
