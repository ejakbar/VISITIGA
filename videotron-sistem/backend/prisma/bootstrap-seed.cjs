'use strict';

const { execFileSync } = require('node:child_process');
const { PrismaClient } = require('@prisma/client');

/**
 * Menjalankan seed awal hanya saat database masih kosong (user count = 0)
 * agar data/password akun yang sudah diubah di production tidak tertimpa ulang.
 */
async function main() {
  const prisma = new PrismaClient();
  try {
    const userCount = await prisma.user.count();
    if (userCount > 0) {
      console.log(`[BootstrapSeed] Database sudah terisi (${userCount} user). Melewati seed awal.`);
      return;
    }

    console.log('[BootstrapSeed] Database masih kosong. Menjalankan prisma/seed.ts...');
    const tsNodeBin = require.resolve('ts-node/dist/bin.js');
    execFileSync(process.execPath, [tsNodeBin, '--transpile-only', 'prisma/seed.ts'], {
      stdio: 'inherit',
    });
    console.log('[BootstrapSeed] Seed awal selesai.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[BootstrapSeed] Gagal menjalankan bootstrap seed:', err);
  process.exit(1);
});
