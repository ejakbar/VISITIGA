import {
  ItemCategory,
  MovementType,
  PrismaClient,
  UnitHardwareType,
  UnitStatus,
} from '@prisma/client';
import { buildSerializedBarcodeUid } from '../src/warehouse/warehouse-units.service';

const prisma = new PrismaClient();

interface NormalizedSkuSeed {
  sku: string;
  branch: 'BANDUNG' | 'JAKARTA' | 'YOGYAKARTA' | 'SURABAYA';
  name: string;
  category: ItemCategory;
  subCategoryName: string;
  availableStock: number;
  installedStock?: number;
  description: string;
}

const SUB_CATEGORIES: Array<{ name: string; minStockPercent: number }> = [
  { name: 'LED Module P4 Outdoor', minStockPercent: 10.0 },
  { name: 'Power Supply 5V 40A', minStockPercent: 15.0 },
  { name: 'Receiving Card Novastar', minStockPercent: 10.0 },
  { name: 'Hardcase Kontainer', minStockPercent: 10.0 },
  { name: 'Kabinet LED', minStockPercent: 10.0 },
  { name: 'LED Module Lintas Pixel', minStockPercent: 10.0 },
  { name: 'Receiving Card & Controller', minStockPercent: 10.0 },
  { name: 'Power Supply & Electrical', minStockPercent: 15.0 },
  { name: 'Display & Audio Video Demo', minStockPercent: 5.0 },
  { name: 'Kabel & Consumable', minStockPercent: 10.0 },
  { name: 'Alat Kerja, Repair & K3', minStockPercent: 5.0 },
  { name: 'Besi & Bracket Rental', minStockPercent: 5.0 },
];

const NORMALIZED_SKUS: NormalizedSkuSeed[] = [
  // ==========================================
  // 1. YOGYAKARTA (RENTAL - Jogja, Global Kantor Jogja, ELECTRICAL Jogja)
  // ==========================================
  {
    sku: 'JGJ-HC-P39-6S',
    branch: 'YOGYAKARTA',
    name: 'Hardcase Rental LED P3.9 (6 Slot)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Hardcase Kontainer',
    availableStock: 9,
    installedStock: 0,
    description:
      '9 Hardcase 6-slot untuk kabinet Rental P3.9 (54/9 BOX - aset JKT via Bandung posisi Jogja). Terdaftar otomatis sebagai unit Hardcase ber-barcode.',
  },
  {
    sku: 'JGJ-CAB-P39-1000',
    branch: 'YOGYAKARTA',
    name: 'Kabinet Rental LED P3.9 1000x500 mm (Qiangli)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Kabinet LED',
    availableStock: 54,
    installedStock: 0,
    description:
      'Kabinet rental P3.9 ukuran 1000x500 mm (AST-JGJ-LED-001-01/0126).',
  },
  {
    sku: 'JGJ-CAB-P39-500',
    branch: 'YOGYAKARTA',
    name: 'Kabinet Rental LED P3.9 500x500 mm (Qiangli)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Kabinet LED',
    availableStock: 54,
    installedStock: 0,
    description:
      'Kabinet rental P3.9 ukuran 500x500 mm (AST-JGJ-LED-001-01/0126).',
  },
  {
    sku: 'JGJ-MOD-P39-RNT',
    branch: 'YOGYAKARTA',
    name: 'Modul LED P3.9 Rental (Qiangli)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'LED Module Lintas Pixel',
    availableStock: 117,
    installedStock: 0,
    description: 'Stok modul sehat LED Rental Yogyakarta P3.9 (Repair: 0).',
  },
  {
    sku: 'JGJ-MOD-GLB',
    branch: 'YOGYAKARTA',
    name: 'Modul LED Stok Global Jogja',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'LED Module Lintas Pixel',
    availableStock: 29,
    installedStock: 0,
    description: 'Stok modul global Kantor Jogja (AST-JGJ-GLB-001-01/0126).',
  },
  {
    sku: 'JGJ-PRC-CL-E80',
    branch: 'YOGYAKARTA',
    name: 'Receiving Card Colorlight E80 (Rental)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Receiving Card & Controller',
    availableStock: 33,
    installedStock: 0,
    description: 'Receiving Card Colorlight E80 unit LED Rental Jogja.',
  },
  {
    sku: 'JGJ-PRC-GLB-RC',
    branch: 'YOGYAKARTA',
    name: 'Receiving Card Stok Global Jogja',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Receiving Card & Controller',
    availableStock: 39,
    installedStock: 0,
    description:
      '38 Receiving Card stok global Jogja (termasuk 6 RC E80) + 1 RC E80 meja repair.',
  },
  {
    sku: 'JGJ-PRC-CTRL-X10',
    branch: 'YOGYAKARTA',
    name: 'Video Controller Colorlight X10',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Receiving Card & Controller',
    availableStock: 1,
    installedStock: 0,
    description: 'Controller utama Colorlight X10 Kantor Jogja.',
  },
  {
    sku: 'JGJ-PRC-CTRL-X2',
    branch: 'YOGYAKARTA',
    name: 'Video Controller Colorlight X2',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Receiving Card & Controller',
    availableStock: 1,
    installedStock: 0,
    description: 'Controller Colorlight X2 Kantor Jogja.',
  },
  {
    sku: 'JGJ-PRC-IPC',
    branch: 'YOGYAKARTA',
    name: 'Industrial PC (IPC) Control Jogja',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Receiving Card & Controller',
    availableStock: 2,
    installedStock: 0,
    description: 'Unit IPC kontrol operasional videotron Kantor Jogja.',
  },
  {
    sku: 'JGJ-PSU-RNT-60A',
    branch: 'YOGYAKARTA',
    name: 'Power Supply Outdoor 5V 60A (Rental)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Power Supply & Electrical',
    availableStock: 51,
    installedStock: 0,
    description: 'Stok sehat 51 unit (catatan tambahan: 4 unit status Repair).',
  },
  {
    sku: 'JGJ-PSU-GLB',
    branch: 'YOGYAKARTA',
    name: 'Power Supply Stok Global Jogja',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Power Supply & Electrical',
    availableStock: 51,
    installedStock: 0,
    description:
      '50 Power Supply stok global Jogja + 1 Talled PSI-CV-5-200-40A di meja repair.',
  },
  {
    sku: 'JGJ-ELC-LEGRAND',
    branch: 'YOGYAKARTA',
    name: 'Power Box / Steker Legrand Rental',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Power Supply & Electrical',
    availableStock: 2,
    installedStock: 0,
    description: 'Power Legrand kelengkapan rental Jogja.',
  },
  {
    sku: 'JGJ-PNL-MCCB-CH',
    branch: 'YOGYAKARTA',
    name: 'MCCB Chint Panel Rental',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Power Supply & Electrical',
    availableStock: 0,
    installedStock: 2,
    description: '1 MCCB Chint terpasang di Panel Rental + 1 dus Golomori.',
  },
  {
    sku: 'JGJ-PNL-KTK-CH',
    branch: 'YOGYAKARTA',
    name: 'Kontaktor Chint',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Power Supply & Electrical',
    availableStock: 2,
    installedStock: 3,
    description:
      'Sisa 1 unit (ELECTRICAL) + 1 dus Golomori; 3 unit terpasang di LED Outdoor Bank DIY.',
  },
  {
    sku: 'JGJ-PNL-KTK-SN38',
    branch: 'YOGYAKARTA',
    name: 'Kontaktor Schneider 38A (Eks JPO Madiun - Rusak)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Power Supply & Electrical',
    availableStock: 0,
    installedStock: 0,
    description: '2 unit berstatus Rusak (eks JPO Madiun), tidak masuk stok sehat.',
  },
  {
    sku: 'JGJ-PNL-TMR-CH',
    branch: 'YOGYAKARTA',
    name: 'Timer Panel Chint',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Power Supply & Electrical',
    availableStock: 2,
    installedStock: 0,
    description: '1 unit (ELECTRICAL) + 1 unit di dus Golomori.',
  },
  {
    sku: 'JGJ-PNL-FUS-FR',
    branch: 'YOGYAKARTA',
    name: 'Fuse Panel Fort',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Power Supply & Electrical',
    availableStock: 2,
    installedStock: 0,
    description: '1 pcs (ELECTRICAL) + 1 pcs di dus Golomori.',
  },
  {
    sku: 'JGJ-CBL-JMP-LAN',
    branch: 'YOGYAKARTA',
    name: 'Kabel Jumper LAN Rental',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 59,
    installedStock: 0,
    description: 'Kabel jumper LAN operasional rental Jogja.',
  },
  {
    sku: 'JGJ-CBL-JMP-PWR',
    branch: 'YOGYAKARTA',
    name: 'Kabel Jumper Power Rental',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 50,
    installedStock: 0,
    description: 'Kabel jumper power operasional rental Jogja.',
  },
  {
    sku: 'JGJ-CBL-PWR-BRK',
    branch: 'YOGYAKARTA',
    name: 'Kabel Power to Breaker Rental',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 2,
    installedStock: 0,
    description: 'Kabel power menuju breaker box rental Jogja.',
  },
  {
    sku: 'JGJ-CBL-LAN-CAT5E',
    branch: 'YOGYAKARTA',
    name: 'Kabel LAN CAT5E (Meter)',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 233,
    installedStock: 0,
    description: 'Total panjang tersisa 233 meter di Gudang Jogja.',
  },
  {
    sku: 'JGJ-CBL-LAN-TRK',
    branch: 'YOGYAKARTA',
    name: 'Kabel LAN Tarikan 50m x 2 (Meter)',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 100,
    installedStock: 0,
    description: '2 roll kabel LAN tarikan @ 50 meter di Gudang Jogja.',
  },
  {
    sku: 'JGJ-CBL-LAN-BIRU',
    branch: 'YOGYAKARTA',
    name: 'Kabel LAN Tarikan Biru (Meter)',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 116,
    installedStock: 0,
    description: 'Gabungan 56m + 3x20m (total 116 meter) di Gudang Jogja.',
  },
  {
    sku: 'JGJ-CBL-LAN-KNG',
    branch: 'YOGYAKARTA',
    name: 'Kabel LAN Kuning (Meter)',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 60,
    installedStock: 0,
    description: 'Gabungan 10m + 19m + 31m (total 60 meter) di Gudang Jogja.',
  },
  {
    sku: 'JGJ-CBL-PWR-3X25',
    branch: 'YOGYAKARTA',
    name: 'Kabel Power 3x2.5 mm (Meter)',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 110,
    installedStock: 40,
    description:
      '100m Supreme + 10m sisa Cina (ELECTRICAL); catatan Global Jogja mencakup 40m terpakai jumper Borneo.',
  },
  {
    sku: 'JGJ-CBL-PWR-4X16',
    branch: 'YOGYAKARTA',
    name: 'Kabel Power 4x16 mm Supreme (Meter)',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 40,
    installedStock: 0,
    description: 'Kabel power 4x16 mm sepanjang 40 meter (Rental Jogja).',
  },
  {
    sku: 'JGJ-CBL-PWR-1X120',
    branch: 'YOGYAKARTA',
    name: 'Kabel Power 1x120 mm Jambo (Meter)',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 10,
    installedStock: 0,
    description: '10 meter kabel power 1x120 mm bekas Semarang.',
  },
  {
    sku: 'JGJ-CBL-GRD-1X16',
    branch: 'YOGYAKARTA',
    name: 'Kabel Grounding NYA 1x16 Supreme (Meter)',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 20,
    installedStock: 0,
    description: '20 meter kabel grounding NYA 1x16 Gudang Jogja.',
  },
  {
    sku: 'JGJ-CSM-LED-P39',
    branch: 'YOGYAKARTA',
    name: 'LED Lamp Pixel P3.9 (Komponen Repair)',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 141,
    installedStock: 0,
    description: 'Stok 141 pcs LED Lamp untuk repair modul di Jogja.',
  },
  {
    sku: 'JGJ-CSM-BAUT-BRK',
    branch: 'YOGYAKARTA',
    name: 'Baut Bracket Rental',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 77,
    installedStock: 0,
    description: '77 pcs baut bracket rental Jogja.',
  },
  {
    sku: 'JGJ-CSM-SLD-PACK',
    branch: 'YOGYAKARTA',
    name: 'Bahan Habis Solder Repair (Timah, Paste, Flux, AutoSealer)',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 4,
    installedStock: 0,
    description:
      'Timah Kitani 0.8mm (1), Mechanic Solder Paste (1), Flux RMA-223 (1), AutoSealer Dextone (1).',
  },
  {
    sku: 'JGJ-CBL-FLAT',
    branch: 'YOGYAKARTA',
    name: 'Kabel Flat Ribbon & Kabel Repair Kit',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 5,
    installedStock: 0,
    description:
      '3 kabel flat ribbon + 1 kabel power PSU to RC + 1 kabel listrik to PSU.',
  },
  {
    sku: 'JGJ-TOOL-MON-LG',
    branch: 'YOGYAKARTA',
    name: 'Monitor LG 22 Inch + Bracket + Mouse Keyboard',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Alat Kerja, Repair & K3',
    availableStock: 1,
    installedStock: 0,
    description: 'Paket operator monitor LG 22", mouse+keyboard, dan bracket.',
  },
  {
    sku: 'JGJ-TOOL-HT-MOTO',
    branch: 'YOGYAKARTA',
    name: 'Handy Talkie (HT) Motorola',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Alat Kerja, Repair & K3',
    availableStock: 2,
    installedStock: 0,
    description: '2 unit HT komunikasi lapangan teknisi Jogja.',
  },
  {
    sku: 'JGJ-TOOL-RPR-SET',
    branch: 'YOGYAKARTA',
    name: 'Perangkat Repair Elektronik (Solder WEP 878D, Pump, Obeng, Pinset)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Alat Kerja, Repair & K3',
    availableStock: 7,
    installedStock: 0,
    description:
      'Solder 878D (1), Soldering Pump RAPID (1), Obeng Elektrik Cordless (1), Obeng JM-8160 (1), Pinset TS-12 (2), Gunting (1).',
  },
  {
    sku: 'JGJ-TOOL-UKUR-EL',
    branch: 'YOGYAKARTA',
    name: 'Alat Ukur Listrik Jogja (Multimeter Excel, Earth Tester Kyoritsu, Testpen)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Alat Kerja, Repair & K3',
    availableStock: 3,
    installedStock: 0,
    description:
      'Digital Multimeter Excel (1), Digital Earth Tester Kyoritsu (1), Testpen Stallion (1).',
  },
  {
    sku: 'JGJ-TOOL-ENG-BOX',
    branch: 'YOGYAKARTA',
    name: 'Perkakas & Mesin Engineer Jogja',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Alat Kerja, Repair & K3',
    availableStock: 22,
    installedStock: 0,
    description:
      'Jet water, Blower, Mesin Las, Cut-off Makita 14", Bor Modern, Bor Bosch 13mm, Gerinda (2), Kunci & Tang Gegep (5), Palu, Pahat, Gergaji, Golok.',
  },
  {
    sku: 'JGJ-K3-HELM',
    branch: 'YOGYAKARTA',
    name: 'Helm Safety / Proyek (Jogja)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Alat Kerja, Repair & K3',
    availableStock: 12,
    installedStock: 0,
    description: '5 helm safety biru Global + 7 helm proyek Engineer.',
  },
  {
    sku: 'JGJ-K3-HARNESS',
    branch: 'YOGYAKARTA',
    name: 'Body Harness Safety (Jogja)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Alat Kerja, Repair & K3',
    availableStock: 2,
    installedStock: 0,
    description: '2 unit Body Harness Engineer Jogja.',
  },
  {
    sku: 'JGJ-K3-SEPATU',
    branch: 'YOGYAKARTA',
    name: 'Sepatu Cor Safety (Jogja)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Alat Kerja, Repair & K3',
    availableStock: 2,
    installedStock: 0,
    description: '2 pasang sepatu cor keselamatan kerja Jogja.',
  },
  {
    sku: 'JGJ-BRK-RENTAL',
    branch: 'YOGYAKARTA',
    name: 'Bracket Konstruksi Rental',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Besi & Bracket Rental',
    availableStock: 23,
    installedStock: 0,
    description: '23 unit bracket pemasangan rental Jogja.',
  },
  {
    sku: 'JGJ-BESI-2X80',
    branch: 'YOGYAKARTA',
    name: 'Besi Konstruksi Rental Ukuran 2x80 (Jogja)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Besi & Bracket Rental',
    availableStock: 6,
    installedStock: 0,
    description: 'Besi konstruksi rental ukuran 2x80 di Gudang Yogyakarta.',
  },
  {
    sku: 'JGJ-BESI-2X1',
    branch: 'YOGYAKARTA',
    name: 'Besi Konstruksi Rental Ukuran 2x1 (Jogja)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Besi & Bracket Rental',
    availableStock: 8,
    installedStock: 0,
    description: 'Besi konstruksi rental ukuran 2x1 di Gudang Yogyakarta.',
  },
  {
    sku: 'JGJ-BESI-15X1',
    branch: 'YOGYAKARTA',
    name: 'Besi Konstruksi Rental Ukuran 1,5x1 (Jogja)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Besi & Bracket Rental',
    availableStock: 4,
    installedStock: 0,
    description: 'Besi konstruksi rental ukuran 1,5x1 di Gudang Yogyakarta.',
  },
  {
    sku: 'JGJ-BESI-2X50',
    branch: 'YOGYAKARTA',
    name: 'Besi Konstruksi Rental Ukuran 2x50 (Jogja)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Besi & Bracket Rental',
    availableStock: 3,
    installedStock: 0,
    description: 'Besi konstruksi rental ukuran 2x50 di Gudang Yogyakarta.',
  },
  {
    sku: 'JGJ-BESI-2X18',
    branch: 'YOGYAKARTA',
    name: 'Besi Konstruksi Rental Ukuran 2x18 (Jogja)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Besi & Bracket Rental',
    availableStock: 7,
    installedStock: 0,
    description: 'Besi konstruksi rental ukuran 2x18 di Gudang Yogyakarta.',
  },
  {
    sku: 'JGJ-BESI-2X15',
    branch: 'YOGYAKARTA',
    name: 'Besi Konstruksi Rental Ukuran 2x15 (Jogja)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Besi & Bracket Rental',
    availableStock: 7,
    installedStock: 0,
    description: 'Besi konstruksi rental ukuran 2x15 di Gudang Yogyakarta.',
  },
  {
    sku: 'JGJ-BESI-15X50',
    branch: 'YOGYAKARTA',
    name: 'Besi Konstruksi Rental Ukuran 1.5x50 (Jogja)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Besi & Bracket Rental',
    availableStock: 2,
    installedStock: 0,
    description: 'Besi konstruksi rental ukuran 1.5x50 di Gudang Yogyakarta.',
  },
  {
    sku: 'JGJ-BESI-2X60',
    branch: 'YOGYAKARTA',
    name: 'Besi Konstruksi Rental Ukuran 2x60 (Jogja)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Besi & Bracket Rental',
    availableStock: 2,
    installedStock: 0,
    description: 'Besi konstruksi rental ukuran 2x60 di Gudang Yogyakarta.',
  },
  {
    sku: 'JGJ-BESI-15X60',
    branch: 'YOGYAKARTA',
    name: 'Besi Konstruksi Rental Ukuran 1.5x60 (Jogja)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Besi & Bracket Rental',
    availableStock: 2,
    installedStock: 0,
    description: 'Besi konstruksi rental ukuran 1.5x60 di Gudang Yogyakarta.',
  },
  {
    sku: 'JGJ-BESI-1X18',
    branch: 'YOGYAKARTA',
    name: 'Besi Konstruksi Rental Ukuran 1x18 (Jogja)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Besi & Bracket Rental',
    availableStock: 3,
    installedStock: 0,
    description: 'Besi konstruksi rental ukuran 1x18 di Gudang Yogyakarta.',
  },
  {
    sku: 'JGJ-BESI-PJG-2M',
    branch: 'YOGYAKARTA',
    name: 'Besi Konstruksi Rental Panjang 2m (Jogja)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Besi & Bracket Rental',
    availableStock: 1,
    installedStock: 0,
    description: 'Besi konstruksi rental panjang 2 meter di Gudang Yogyakarta.',
  },
  {
    sku: 'JGJ-BESI-PJG-3M',
    branch: 'YOGYAKARTA',
    name: 'Besi Konstruksi Rental Panjang 3m (Jogja)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Besi & Bracket Rental',
    availableStock: 2,
    installedStock: 0,
    description: 'Besi konstruksi rental panjang 3 meter di Gudang Yogyakarta.',
  },

  // ==========================================
  // 2. JAKARTA (Global Kantor Jakarta & ELECTRICAL Jakarta)
  // ==========================================
  {
    sku: 'JKT-CAB-1000X500',
    branch: 'JAKARTA',
    name: 'Kabinet LED 1000x500 mm (Jakarta)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Kabinet LED',
    availableStock: 48,
    installedStock: 0,
    description:
      'Total 54 kabinet di Gudang Jakarta; 48 unit lengkap + 6 unit hanya rangka (tidak masuk availableStock).',
  },
  {
    sku: 'JKT-CAB-500X500',
    branch: 'JAKARTA',
    name: 'Kabinet LED 500x500 mm (Jakarta)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Kabinet LED',
    availableStock: 5,
    installedStock: 0,
    description:
      'Total 6 kabinet di Gudang Jakarta; 5 unit lengkap + 1 unit hanya rangka.',
  },
  {
    sku: 'JKT-CAB-RC-SRN',
    branch: 'JAKARTA',
    name: 'Kabinet + Receiving Card (New — Proyek Sarinah)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Kabinet LED',
    availableStock: 8,
    installedStock: 0,
    description: 'Stok baru kelengkapan proyek Sarinah posisi Jakarta.',
  },
  {
    sku: 'JKT-MOD-P15-SRN',
    branch: 'JAKARTA',
    name: 'Modul LED P1.5 COB Lampro (New — Proyek Sarinah)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'LED Module Lintas Pixel',
    availableStock: 16,
    installedStock: 0,
    description: 'Modul P1.5 COB baru proyek Sarinah.',
  },
  {
    sku: 'JKT-MOD-P25-LMP',
    branch: 'JAKARTA',
    name: 'Modul LED P2.5 Lampro',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'LED Module Lintas Pixel',
    availableStock: 37,
    installedStock: 0,
    description: 'Hasil Stock Opname Gudang Jakarta per 15 Juli 2026.',
  },
  {
    sku: 'JKT-MOD-P25-QC',
    branch: 'JAKARTA',
    name: 'Modul LED P2.5 QC',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'LED Module Lintas Pixel',
    availableStock: 19,
    installedStock: 0,
    description: 'Hasil Stock Opname Gudang Jakarta per 15 Juli 2026.',
  },
  {
    sku: 'JKT-MOD-P5-KRW',
    branch: 'JAKARTA',
    name: 'Modul LED P5 (Eks Karawang)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'LED Module Lintas Pixel',
    availableStock: 4,
    installedStock: 0,
    description: 'Modul P5 eks Karawang (Stock Opname 15 Juli 2026).',
  },
  {
    sku: 'JKT-MOD-RNT',
    branch: 'JAKARTA',
    name: 'Modul LED Rental Jakarta',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'LED Module Lintas Pixel',
    availableStock: 1,
    installedStock: 0,
    description:
      '1 unit di Opname 15 Jul 2026 (catatan tabel rekap/log: 18 repair / 54 rusak & 36 repair di Jogja).',
  },
  {
    sku: 'JKT-PRC-CL-E80',
    branch: 'JAKARTA',
    name: 'Receiving Card Colorlight E80',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Receiving Card & Controller',
    availableStock: 6,
    installedStock: 0,
    description: 'Opname 15 Juli 2026 Gudang Jakarta.',
  },
  {
    sku: 'JKT-PRC-CL-E120',
    branch: 'JAKARTA',
    name: 'Receiving Card Colorlight E120',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Receiving Card & Controller',
    availableStock: 21,
    installedStock: 0,
    description: 'Opname 15 Juli 2026 Gudang Jakarta.',
  },
  {
    sku: 'JKT-PRC-CL-5A75B',
    branch: 'JAKARTA',
    name: 'Receiving Card Colorlight 5A-75B',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Receiving Card & Controller',
    availableStock: 3,
    installedStock: 0,
    description: 'Opname 15 Juli 2026 Gudang Jakarta.',
  },
  {
    sku: 'JKT-PRC-CL-5A75E',
    branch: 'JAKARTA',
    name: 'Receiving Card Colorlight 5A-75E',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Receiving Card & Controller',
    availableStock: 3,
    installedStock: 0,
    description: 'Opname 15 Juli 2026 Gudang Jakarta.',
  },
  {
    sku: 'JKT-PRC-NV-MRV328',
    branch: 'JAKARTA',
    name: 'Receiving Card Novastar MRV-328',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Receiving Card & Controller',
    availableStock: 6,
    installedStock: 0,
    description: 'Opname 15 Juli 2026 Gudang Jakarta.',
  },
  {
    sku: 'JKT-PSU-YOUYI',
    branch: 'JAKARTA',
    name: 'Power Supply Youyi',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Power Supply & Electrical',
    availableStock: 20,
    installedStock: 0,
    description: 'Total 37 unit di Opname; 20 sehat + 17 rusak (dipisahkan).',
  },
  {
    sku: 'JKT-PSU-PUSPRO',
    branch: 'JAKARTA',
    name: 'Power Supply Puspro',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Power Supply & Electrical',
    availableStock: 2,
    installedStock: 0,
    description: 'Opname 15 Juli 2026 Gudang Jakarta.',
  },
  {
    sku: 'JKT-PSU-RUSAK-MIX',
    branch: 'JAKARTA',
    name: 'Power Supply Lampro & CZCL (Rusak)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Power Supply & Electrical',
    availableStock: 0,
    installedStock: 0,
    description: '1 unit Lampro rusak + 1 unit CZCL rusak (perlu repair/scrap).',
  },
  {
    sku: 'JKT-DSP-DEMO-SET',
    branch: 'JAKARTA',
    name: 'Unit Display Demo & Sampel Jakarta (P15, P6, P3.9 W/B, P2.5 Flex, IFP 55", Stand Banner)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Display & Audio Video Demo',
    availableStock: 7,
    installedStock: 0,
    description:
      '7 unit sampel display kantor Jakarta (+ catatan 1 unit P8 & Modul P10 SMD Fabulux milik Andy).',
  },
  {
    sku: 'JKT-PRC-CTRL-MIX',
    branch: 'JAKARTA',
    name: 'Video Controller Novastar MCTRL, Colorlight X6 & X4m',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Receiving Card & Controller',
    availableStock: 3,
    installedStock: 0,
    description:
      'MCTRL Novastar (1), Colorlight X6 (1), Colorlight X4m (1) (+ 1 Novastar TB30 milik Andy).',
  },
  {
    sku: 'JKT-PRC-HIK-CTL',
    branch: 'JAKARTA',
    name: 'LED Control Hikvision & LED Vacuum Tools (Proyek Pupuk Kujang)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Receiving Card & Controller',
    availableStock: 0,
    installedStock: 2,
    description: 'Dikirim/terpasang di proyek Pupuk Kujang.',
  },
  {
    sku: 'JKT-AV-MEETING',
    branch: 'JAKARTA',
    name: 'Perangkat Audio Video Jakarta (Videobar RC10, PTZ Cam RC821U, Speaker JBL, Mic, Amp, Projector)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Display & Audio Video Demo',
    availableStock: 9,
    installedStock: 0,
    description:
      'Videobar Rockware RC10 (1), PTZ Cam RC821U (1), Receiver Mic Dusenberg (1), Mic Dusenberg (2), Amp LM Acoustic (1), Speaker JBL (2), Projector Cheerlux (1).',
  },
  {
    sku: 'JKT-PNL-MCB-63A',
    branch: 'JAKARTA',
    name: 'MCB 1 Phase Schneider 63A (Eks Tanah Abang)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Power Supply & Electrical',
    availableStock: 24,
    installedStock: 0,
    description: '24 pcs MCB 1 Phase Schneider 63A bekas proyek Tanah Abang.',
  },
  {
    sku: 'JKT-PNL-MCB-25A',
    branch: 'JAKARTA',
    name: 'MCB 1 Phase Schneider iC60N 25A',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Power Supply & Electrical',
    availableStock: 2,
    installedStock: 4,
    description: '2 sisa di Jakarta; 3 terpakai di BSD dan 1 di Bandung.',
  },
  {
    sku: 'JKT-PNL-MCB-RSK',
    branch: 'JAKARTA',
    name: 'MCB 1P 32A (5) & 3P 25A (1) Bekas Rusak',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Power Supply & Electrical',
    availableStock: 0,
    installedStock: 0,
    description: '5 pcs MCB 1P 32A eks Bali Sanur + 1 pcs MCB 3P 25A eks Karawang (Rusak).',
  },
  {
    sku: 'JKT-PNL-TMR-H3CR',
    branch: 'JAKARTA',
    name: 'Timer Panel H3CR (Stok Tanah Abang)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Power Supply & Electrical',
    availableStock: 5,
    installedStock: 0,
    description: '5 pcs Timer H3CR kondisi Bagus.',
  },
  {
    sku: 'JKT-PNL-RLY-SN',
    branch: 'JAKARTA',
    name: 'Relay Schneider',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Power Supply & Electrical',
    availableStock: 3,
    installedStock: 1,
    description: '3 sisa di Gudang Jakarta; 1 terpasang di Panel Mockup.',
  },
  {
    sku: 'JKT-ELC-GENSET10',
    branch: 'JAKARTA',
    name: 'Genset 10 KVA',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Power Supply & Electrical',
    availableStock: 1,
    installedStock: 0,
    description: '1 unit Genset 10 KVA Kantor Jakarta.',
  },
  {
    sku: 'JKT-CBL-LAN-SRN',
    branch: 'JAKARTA',
    name: 'Kabel LAN (New — Proyek Sarinah)',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 7,
    installedStock: 0,
    description: '7 unit kabel LAN baru kelengkapan proyek Sarinah.',
  },
  {
    sku: 'JKT-CBL-PWR-SRN',
    branch: 'JAKARTA',
    name: 'Kabel Power (New — Proyek Sarinah)',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 7,
    installedStock: 0,
    description: '7 unit kabel power baru kelengkapan proyek Sarinah.',
  },
  {
    sku: 'JKT-CBL-LAN-MTR',
    branch: 'JAKARTA',
    name: 'Kabel LAN Abu-Abu & Kuning (Meter)',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 55,
    installedStock: 0,
    description: '20m Kabel LAN Abu-Abu + 35m Kabel LAN Kuning.',
  },
  {
    sku: 'JKT-CBL-PWR-MTR',
    branch: 'JAKARTA',
    name: 'Kabel Power 4x10, 4x11 & 3x4 Supreme (Meter)',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 80,
    installedStock: 0,
    description: 'Kabel 4x10 (40m) + 4x11 (10m) + 3x4 bekas Tanah Abang (30m).',
  },
  {
    sku: 'JKT-CSM-TL18W',
    branch: 'JAKARTA',
    name: 'Lampu TL Philips 18 Watt (Stok Tanah Abang)',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 2,
    installedStock: 0,
    description: '2 pcs Lampu TL 18W Philips Gudang Jakarta.',
  },
  {
    sku: 'JKT-TOOL-UKUR',
    branch: 'JAKARTA',
    name: 'Alat Ukur Listrik Jakarta (Kyoritsu 2007R, Earth Tester, Diyu 30-1, Excel, Laser Sndway)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Alat Kerja, Repair & K3',
    availableStock: 6,
    installedStock: 0,
    description:
      'Kyoritsu 2007R (1), Insulation Tester Diyu 30-1 (1), Earth Tester Kyoritsu (1), Digital Multimeter Excel (1), Meteran Laser Sndway (1), Meteran (1).',
  },
  {
    sku: 'JKT-TOOL-POWER',
    branch: 'JAKARTA',
    name: 'Power Tools Jakarta (Bor Ast & Orion, Gerinda Keymi/Reaim, Obeng Elektrik)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Alat Kerja, Repair & K3',
    availableStock: 8,
    installedStock: 0,
    description:
      'Bor Baterai Ast (1), Bor Baterai Orion (2), Gerinda Baterai Keymi (1) & Reaim (1), Gerinda (1), Obeng Elektrik (1), Lampu Meja MT-811 (1).',
  },
  {
    sku: 'JKT-TOOL-HAND',
    branch: 'JAKARTA',
    name: 'Perkakas Tangan, Hand Truck Trolley 150kg & Kunci Jakarta',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Alat Kerja, Repair & K3',
    availableStock: 22,
    installedStock: 0,
    description:
      'Hand Truck 150kg (1), Obeng Set KDK/KGK (3), Tang Potong/Skun/Gegep/Crimping (6), Kunci 17/L12/Pas/Kabinet (6), Mata Bor, Cutter, Palu, Gergaji, Pahat, Golok.',
  },
  {
    sku: 'JKT-K3-HELM',
    branch: 'JAKARTA',
    name: 'Helm Proyek (Jakarta)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Alat Kerja, Repair & K3',
    availableStock: 7,
    installedStock: 0,
    description: '7 unit Helm Proyek Gudang Jakarta.',
  },
  {
    sku: 'JKT-K3-HARNESS',
    branch: 'JAKARTA',
    name: 'Body Harness Safety (Jakarta)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Alat Kerja, Repair & K3',
    availableStock: 2,
    installedStock: 0,
    description: '2 unit Body Harness (Opname 15 Juli 2026 Jakarta).',
  },
  {
    sku: 'JKT-K3-SEPATU',
    branch: 'JAKARTA',
    name: 'Sepatu Cor Safety (Jakarta)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Alat Kerja, Repair & K3',
    availableStock: 2,
    installedStock: 0,
    description: '2 unit Sepatu Cor Gudang Jakarta.',
  },
  {
    sku: 'JKT-BESI-300X80',
    branch: 'JAKARTA',
    name: 'Besi Konstruksi Rental Ukuran 300x80 (Jakarta)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Besi & Bracket Rental',
    availableStock: 6,
    installedStock: 0,
    description: 'Besi rental ukuran 300x80 di Gudang Jakarta.',
  },
  {
    sku: 'JKT-BESI-200X80',
    branch: 'JAKARTA',
    name: 'Besi Konstruksi Rental Ukuran 200x80 (Jakarta)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Besi & Bracket Rental',
    availableStock: 9,
    installedStock: 0,
    description: 'Besi rental ukuran 200x80 di Gudang Jakarta.',
  },
  {
    sku: 'JKT-BESI-200X100',
    branch: 'JAKARTA',
    name: 'Besi Konstruksi Rental Ukuran 200x100 (Jakarta)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Besi & Bracket Rental',
    availableStock: 7,
    installedStock: 0,
    description: 'Besi rental ukuran 200x100 di Gudang Jakarta.',
  },
  {
    sku: 'JKT-BESI-150X80',
    branch: 'JAKARTA',
    name: 'Besi Konstruksi Rental Ukuran 150x80 (Jakarta)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Besi & Bracket Rental',
    availableStock: 15,
    installedStock: 0,
    description: 'Besi rental ukuran 150x80 di Gudang Jakarta.',
  },
  {
    sku: 'JKT-BESI-200X20',
    branch: 'JAKARTA',
    name: 'Besi Konstruksi Rental Ukuran 200x20 (Jakarta)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Besi & Bracket Rental',
    availableStock: 6,
    installedStock: 0,
    description: 'Besi rental ukuran 200x20 di Gudang Jakarta.',
  },
  {
    sku: 'JKT-BESI-300X25',
    branch: 'JAKARTA',
    name: 'Besi Konstruksi Rental Ukuran 300x25 (Jakarta)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Besi & Bracket Rental',
    availableStock: 2,
    installedStock: 0,
    description: 'Besi rental ukuran 300x25 di Gudang Jakarta.',
  },
  {
    sku: 'JKT-BESI-HLW-4X4',
    branch: 'JAKARTA',
    name: 'Besi Hollow Rental Ukuran 4x4 (Jakarta)',
    category: ItemCategory.TOOLS_EQUIPMENT,
    subCategoryName: 'Besi & Bracket Rental',
    availableStock: 2,
    installedStock: 0,
    description: 'Besi hollow rental ukuran 4x4 di Gudang Jakarta.',
  },

  // ==========================================
  // 3. SURABAYA (Global Kantor Surabaya & ELECTRICAL Surabaya)
  // ==========================================
  {
    sku: 'SBY-HC-KOSONG',
    branch: 'SURABAYA',
    name: 'Hardcase Kosong Kontainer (6 Slot)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Hardcase Kontainer',
    availableStock: 7,
    installedStock: 0,
    description:
      '7 Hardcase kosong di Gudang Surabaya (AST-SBY-GLB-001-01/0126). Terdaftar otomatis sebagai unit Hardcase ber-barcode.',
  },
  {
    sku: 'SBY-CAB-P8-OUT',
    branch: 'SURABAYA',
    name: 'Kabinet LED Outdoor P8 (Surabaya)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Kabinet LED',
    availableStock: 41,
    installedStock: 0,
    description: '41 unit Kabinet P8 hasil Stock Opname 29 Jan 2026 Surabaya.',
  },
  {
    sku: 'SBY-CAB-P39-RNT',
    branch: 'SURABAYA',
    name: 'Kabinet LED Rental P3.9 Qiangli (Surabaya)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Kabinet LED',
    availableStock: 6,
    installedStock: 0,
    description: '6 unit Kabinet Rental P3.9 Qiangli di Gudang Surabaya.',
  },
  {
    sku: 'SBY-MOD-P8-OUT',
    branch: 'SURABAYA',
    name: 'Modul LED Outdoor P8 (Surabaya)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'LED Module Lintas Pixel',
    availableStock: 12,
    installedStock: 0,
    description: '12 pcs Modul P8 hasil Stock Opname 29 Jan 2026 Surabaya.',
  },
  {
    sku: 'SBY-PSU-A200AF5',
    branch: 'SURABAYA',
    name: 'Power Supply A200AF5 (Surabaya)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Power Supply & Electrical',
    availableStock: 71,
    installedStock: 0,
    description: '71 unit Power Supply A200AF5 (45+26) di Gudang Surabaya.',
  },
  {
    sku: 'SBY-GRD-PETIR',
    branch: 'SURABAYA',
    name: 'Penangkal Petir Tombak + Pipa Paralon 200cm',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Power Supply & Electrical',
    availableStock: 1,
    installedStock: 0,
    description: '1 set Penangkal Petir Tombak beserta paralon 200cm di Surabaya.',
  },
  {
    sku: 'SBY-GRD-ROD',
    branch: 'SURABAYA',
    name: 'Batang Tembaga Grounding (Sisa 130cm & 150cm)',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 2,
    installedStock: 2,
    description:
      '2 pcs tersisa di Surabaya (130cm & 150cm); 2 pcs (200cm & 250cm) terpakai di Bali Ramayana.',
  },
  {
    sku: 'SBY-CBL-4X35',
    branch: 'SURABAYA',
    name: 'Kabel Power 4x35 mm Supreme (Meter)',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 8,
    installedStock: 0,
    description: '8 meter kabel power 4x35 bekas Golomori di Gudang Surabaya.',
  },
  {
    sku: 'SBY-CBL-BC',
    branch: 'SURABAYA',
    name: 'Kabel Grounding BC (Meter)',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 10,
    installedStock: 10,
    description: '10m sisa di Surabaya; 10m terpakai di proyek Bali Ramayana.',
  },

  // ==========================================
  // 4. BANDUNG (Global Kantor Bandung & ELECTRICAL Bandung)
  // ==========================================
  {
    sku: 'BDG-SMP-OUTDOOR',
    branch: 'BANDUNG',
    name: 'Unit Sampel Display Outdoor (P4, P5, P6, P8)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Display & Audio Video Demo',
    availableStock: 4,
    installedStock: 0,
    description: 'Sampel unit display Outdoor masing-masing 1 unit (P4, P5, P6, P8) di Bandung.',
  },
  {
    sku: 'BDG-SMP-P15-TR',
    branch: 'BANDUNG',
    name: 'Unit Sampel Display Outdoor Transparan P15',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Display & Audio Video Demo',
    availableStock: 1,
    installedStock: 0,
    description: 'Sampel display transparan P15 Kantor Bandung.',
  },
  {
    sku: 'BDG-SMP-INDOOR',
    branch: 'BANDUNG',
    name: 'Unit Sampel Display Indoor (P1.8 & LED Standing)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Display & Audio Video Demo',
    availableStock: 2,
    installedStock: 0,
    description: '1 unit Indoor P1.8 + 1 unit LED Standing Kantor Bandung.',
  },
  {
    sku: 'BDG-SMP-COB',
    branch: 'BANDUNG',
    name: 'Unit Sampel Display Indoor COB 1.5 & COB 1.2 (Posisi Jakarta)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Display & Audio Video Demo',
    availableStock: 0,
    installedStock: 2,
    description: 'Milik Bandung yang saat ini berada di posisi Jakarta.',
  },
  {
    sku: 'BDG-SMP-P39-RNT',
    branch: 'BANDUNG',
    name: 'Unit Sampel Display Rental P3.9',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Display & Audio Video Demo',
    availableStock: 1,
    installedStock: 0,
    description: '1 unit sampel Rental P3.9 Kantor Bandung.',
  },
  {
    sku: 'BDG-CAB-JKT-P8',
    branch: 'BANDUNG',
    name: 'Kabinet Outdoor P8 (Titipan Jakarta di Bandung)',
    category: ItemCategory.SPAREPART_ASSET,
    subCategoryName: 'Kabinet LED',
    availableStock: 16,
    installedStock: 0,
    description: '16 unit Outdoor P8 aset Jakarta yang dititipkan di Bandung.',
  },
  {
    sku: 'BDG-CBL-JKT-BOX',
    branch: 'BANDUNG',
    name: 'Kabel Operasional (Titipan Jakarta - Box)',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 1,
    installedStock: 0,
    description: '1 box kabel titipan Jakarta di Bandung.',
  },
  {
    sku: 'BDG-CBL-4X16',
    branch: 'BANDUNG',
    name: 'Kabel Power 4x16 mm Supreme Bandung (Meter)',
    category: ItemCategory.CONSUMABLE,
    subCategoryName: 'Kabel & Consumable',
    availableStock: 40,
    installedStock: 0,
    description: '40 meter kabel power 4x16 mm posisi Gudang Bandung.',
  },
];

async function ensureHardcasesRegistered(params: {
  branch: 'SURABAYA' | 'YOGYAKARTA';
  itemId: string;
  itemName: string;
  count: number;
  capacity: 6 | 12;
  serialPrefix: string;
  barcodePrefix: string;
  legacyBarcodePrefix?: string;
  notes: string;
}) {
  let created = 0;
  for (let i = 1; i <= params.count; i += 1) {
    const seq3 = String(i).padStart(3, '0');
    const seq6 = String(i).padStart(6, '0');
    const serialNumber = `${params.serialPrefix}-${seq3}`;
    const barcodeUid = `${params.barcodePrefix}-${seq6}`;
    const legacyBarcode = params.legacyBarcodePrefix
      ? `${params.legacyBarcodePrefix}-${seq3}`
      : null;

    if (legacyBarcode) {
      const legacyUnit = await prisma.inventoryUnit.findUnique({
        where: { barcodeUid: legacyBarcode },
      });
      if (legacyUnit) {
        const collision = await prisma.inventoryUnit.findUnique({
          where: { barcodeUid },
        });
        if (!collision) {
          await prisma.inventoryUnit.update({
            where: { id: legacyUnit.id },
            data: { barcodeUid },
          });
        }
        continue;
      }
    }

    const existing = await prisma.inventoryUnit.findFirst({
      where: {
        OR: [{ barcodeUid }, { serialNumber }],
      },
    });
    if (existing) continue;

    await prisma.inventoryUnit.create({
      data: {
        barcodeUid,
        serialNumber,
        name: params.itemName,
        unitType: UnitHardwareType.HARDCASE,
        branch: params.branch,
        capacity: params.capacity,
        status: UnitStatus.AVAILABLE,
        notes: params.notes,
        itemId: params.itemId,
      },
    });
    created += 1;
  }
  return created;
}

/**
 * Migrasikan sisa unit barcode format lama (V3G-...) ke format pendek 12 karakter
 * agar Code 128 tetap ringkas dan terbaca oleh pemindai kamera.
 */
async function migrateLegacyUnitsToCompactBarcode(): Promise<number> {
  const legacyUnits = await prisma.inventoryUnit.findMany({
    where: { barcodeUid: { startsWith: 'V3G-' } },
    select: { id: true, branch: true, unitType: true },
    orderBy: { barcodeUid: 'asc' },
  });
  if (legacyUnits.length === 0) return 0;

  const existingCodes = new Set(
    (
      await prisma.inventoryUnit.findMany({
        select: { barcodeUid: true },
      })
    ).map((u) => u.barcodeUid),
  );

  let migrated = 0;
  for (const unit of legacyUnits) {
    let candidate = buildSerializedBarcodeUid(unit.branch, unit.unitType);
    while (existingCodes.has(candidate)) {
      candidate = buildSerializedBarcodeUid(unit.branch, unit.unitType);
    }
    existingCodes.add(candidate);
    await prisma.inventoryUnit.update({
      where: { id: unit.id },
      data: { barcodeUid: candidate },
    });
    migrated += 1;
  }
  return migrated;
}

async function main() {
  // Bersihkan SKU gabungan lama sebelum diganti per ukuran
  await prisma.inventoryItem.deleteMany({
    where: {
      OR: [
        { sku: 'JGJ-BESI-RENTAL', branch: 'YOGYAKARTA' },
        { sku: 'JKT-BESI-RENTAL', branch: 'JAKARTA' },
      ],
    },
  });

  const subCategoryMap = new Map<string, string>();
  for (const sub of SUB_CATEGORIES) {
    const record = await prisma.warehouseSubCategory.upsert({
      where: { name: sub.name },
      update: { minStockPercent: sub.minStockPercent },
      create: { name: sub.name, minStockPercent: sub.minStockPercent },
    });
    subCategoryMap.set(sub.name, record.id);
  }

  let upsertedCount = 0;
  let createdMovementCount = 0;
  const itemIdsByKey = new Map<string, { id: string; name: string }>();

  for (const entry of NORMALIZED_SKUS) {
    const subCategoryId = subCategoryMap.get(entry.subCategoryName) ?? null;
    const existing = await prisma.inventoryItem.findUnique({
      where: {
        sku_branch: {
          sku: entry.sku,
          branch: entry.branch,
        },
      },
    });

    const record = await prisma.inventoryItem.upsert({
      where: {
        sku_branch: {
          sku: entry.sku,
          branch: entry.branch,
        },
      },
      update: {},
      create: {
        sku: entry.sku,
        branch: entry.branch,
        name: entry.name,
        category: entry.category,
        subCategoryId,
        availableStock: entry.availableStock,
        installedStock: entry.installedStock ?? 0,
        description: entry.description,
        lastOpnameAt: new Date(),
      },
    });

    itemIdsByKey.set(`${entry.branch}:${entry.sku}`, {
      id: record.id,
      name: record.name,
    });
    upsertedCount += 1;

    if (!existing && entry.availableStock > 0) {
      await prisma.stockMovement.create({
        data: {
          itemId: record.id,
          type: MovementType.IN,
          quantity: entry.availableStock,
          notes: `Import Master SKU ternormalisasi (${entry.branch})`,
        },
      });
      createdMovementCount += 1;
    }
  }

  const sbyHc = itemIdsByKey.get('SURABAYA:SBY-HC-KOSONG');
  const jgjHc = itemIdsByKey.get('YOGYAKARTA:JGJ-HC-P39-6S');

  const createdSbyHcUnits = sbyHc
    ? await ensureHardcasesRegistered({
        branch: 'SURABAYA',
        itemId: sbyHc.id,
        itemName: sbyHc.name,
        count: 7,
        capacity: 6,
        serialPrefix: 'HC-SBY',
        barcodePrefix: 'SB-HC',
        legacyBarcodePrefix: 'V3G-SUR-HC-261211',
        notes: 'Auto-registrasi 7 Hardcase Kosong Surabaya (6 Slot)',
      })
    : 0;

  const createdJgjHcUnits = jgjHc
    ? await ensureHardcasesRegistered({
        branch: 'YOGYAKARTA',
        itemId: jgjHc.id,
        itemName: jgjHc.name,
        count: 9,
        capacity: 6,
        serialPrefix: 'HC-RNT-P39',
        barcodePrefix: 'YG-HC',
        legacyBarcodePrefix: 'V3G-YOG-HC-261211',
        notes: 'Auto-registrasi 9 Hardcase 6-Slot Rental P3.9 (posisi Jogja)',
      })
    : 0;

  const migratedLegacyUnits = await migrateLegacyUnitsToCompactBarcode();

  const countsByBranch = await prisma.inventoryItem.groupBy({
    by: ['branch'],
    _count: { id: true },
    _sum: { availableStock: true, installedStock: true },
  });

  const hardcaseCount = await prisma.inventoryUnit.count({
    where: { unitType: UnitHardwareType.HARDCASE },
  });

  console.log(
    JSON.stringify(
      {
        upsertedCount,
        createdMovementCount,
        createdSbyHcUnits,
        createdJgjHcUnits,
        migratedLegacyUnits,
        hardcaseCount,
        countsByBranch,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((err) => {
    console.error('Import normalisasi gagal:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
