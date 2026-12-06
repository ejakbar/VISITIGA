import {
  BadRequestException,
  Controller,
  ForbiddenException,
  NotFoundException,
  Post,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { SkipThrottle } from '@nestjs/throttler';
import { timingSafeEqual } from 'crypto';
import type { Request } from 'express';
import * as fs from 'fs';
import { memoryStorage } from 'multer';
import * as path from 'path';
import { Public } from './common/decorators/public.decorator';
import { getUploadsRootDir } from './common/utils/multer-photo.config';
import { CmsService } from './cms/cms.module';
import { PrismaService } from './prisma/prisma.service';

@SkipThrottle()
@Public()
@Controller('internal-sync')
export class InternalSyncController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cmsService: CmsService,
  ) {}

  private assertAuthorized(req: Request) {
    const expected = process.env.MIGRATION_SECRET?.trim();
    if (!expected || expected.length < 32) {
      throw new NotFoundException();
    }
    const providedHeader = req.headers['x-migration-secret'];
    const provided =
      typeof providedHeader === 'string' ? providedHeader.trim() : '';
    const expectedBuf = Buffer.from(expected, 'utf8');
    const providedBuf = Buffer.from(provided, 'utf8');
    if (
      expectedBuf.length !== providedBuf.length ||
      !timingSafeEqual(expectedBuf, providedBuf)
    ) {
      throw new ForbiddenException('Invalid migration token.');
    }
  }

  @Post('database')
  async syncDatabase(@Req() req: Request) {
    this.assertAuthorized(req);
    const tables = req.body as Record<string, Array<Record<string, unknown>>>;
    if (!tables || typeof tables !== 'object') {
      throw new BadRequestException('Invalid payload');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.stockMovement.deleteMany();
      await tx.ticket.deleteMany();
      await tx.serviceOrder.deleteMany();
      await tx.videotronSite.deleteMany();
      await tx.inventoryItem.deleteMany();
      await tx.warehouseSubCategory.deleteMany();
      await tx.portfolioProject.deleteMany();
      await tx.landingContent.deleteMany();
      await tx.user.deleteMany();
      await tx.branchOffice.deleteMany();

      if (tables.branchOffices?.length) {
        await tx.branchOffice.createMany({ data: tables.branchOffices as never });
      }
      if (tables.users?.length) {
        await tx.user.createMany({ data: tables.users as never });
      }
      if (tables.landingContents?.length) {
        await tx.landingContent.createMany({
          data: tables.landingContents as never,
        });
      }
      if (tables.portfolioProjects?.length) {
        await tx.portfolioProject.createMany({
          data: tables.portfolioProjects as never,
        });
      }
      if (tables.warehouseSubCategories?.length) {
        await tx.warehouseSubCategory.createMany({
          data: tables.warehouseSubCategories as never,
        });
      }
      if (tables.inventoryItems?.length) {
        await tx.inventoryItem.createMany({
          data: tables.inventoryItems as never,
        });
      }
      if (tables.videotronSites?.length) {
        await tx.videotronSite.createMany({
          data: tables.videotronSites as never,
        });
      }
      if (tables.serviceOrders?.length) {
        await tx.serviceOrder.createMany({
          data: tables.serviceOrders as never,
        });
      }
      if (tables.tickets?.length) {
        await tx.ticket.createMany({ data: tables.tickets as never });
      }
      if (tables.stockMovements?.length) {
        await tx.stockMovement.createMany({
          data: tables.stockMovements as never,
        });
      }

      return {
        branchOffices: await tx.branchOffice.count(),
        users: await tx.user.count(),
        landingContents: await tx.landingContent.count(),
        portfolioProjects: await tx.portfolioProject.count(),
        warehouseSubCategories: await tx.warehouseSubCategory.count(),
        inventoryItems: await tx.inventoryItem.count(),
        videotronSites: await tx.videotronSite.count(),
        serviceOrders: await tx.serviceOrder.count(),
        tickets: await tx.ticket.count(),
        stockMovements: await tx.stockMovement.count(),
      };
    });

    this.cmsService.invalidateLandingCache();
    return { synced: true, counts: result };
  }

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  uploadAsset(
    @Req() req: Request,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    this.assertAuthorized(req);
    const relPath =
      typeof (req.body as Record<string, unknown>)?.relativePath === 'string'
        ? ((req.body as Record<string, unknown>).relativePath as string).trim()
        : '';
    if (!/^(avatars|cms|tickets)\/[a-zA-Z0-9._-]+$/.test(relPath) || !file) {
      throw new BadRequestException('Invalid upload payload');
    }
    const dest = path.join(getUploadsRootDir(), relPath);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, file.buffer);
    return { uploaded: relPath, size: file.size };
  }
}
