import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Injectable,
  Logger,
  Module,
  NotFoundException,
  OnModuleInit,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import { Role } from '@prisma/client';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { EventsGateway } from '../events/events.module';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';

export class UpsertLandingContentDto {
  @IsString()
  @IsNotEmpty({ message: 'sectionKey wajib diisi (contoh: HERO, ABOUT).' })
  sectionKey: string;

  @IsString()
  @IsNotEmpty({ message: 'Judul konten wajib diisi.' })
  title: string;

  @IsOptional()
  @IsString()
  subtitle?: string;

  @IsOptional()
  @IsString()
  body?: string;

  @IsOptional()
  @IsString()
  mediaUrl?: string;
}

export class UpdateLandingContentDto extends PartialType(
  UpsertLandingContentDto,
) {}

export const INITIAL_PORTFOLIO_PROJECTS: Array<{
  title: string;
  category: string;
  sectorLabel: string;
  specBadge: string;
  clientName: string;
  location: string;
  description: string;
  imageUrl: string;
  isFeatured: boolean;
  displayOrder: number;
  completedAt: Date;
}> = [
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
    title: 'The Edge Bali – LED Lighting Indoor & Outdoor (Lounge & Ballroom)',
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
];

export class CreatePortfolioProjectDto {
  @IsString()
  @IsNotEmpty({ message: 'Judul proyek portofolio wajib diisi.' })
  title: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  sectorLabel?: string;

  @IsOptional()
  @IsString()
  specBadge?: string;

  @IsOptional()
  @IsString()
  clientName?: string;

  @IsOptional()
  @IsString()
  location?: string;

  @IsString()
  @IsNotEmpty({ message: 'Deskripsi proyek wajib diisi.' })
  description: string;

  @IsString()
  @IsNotEmpty({ message: 'URL gambar proyek wajib diisi.' })
  imageUrl: string;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isFeatured?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  displayOrder?: number;

  @IsOptional()
  @IsDateString()
  completedAt?: string;
}

export class UpdatePortfolioProjectDto extends PartialType(
  CreatePortfolioProjectDto,
) {}

@Injectable()
export class CmsService implements OnModuleInit {
  private readonly logger = new Logger(CmsService.name);
  private landingBundleCache: {
    data: { sections: unknown[]; portfolios: unknown[] };
    expiresAt: number;
  } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  private invalidateLandingCache() {
    this.landingBundleCache = null;
  }

  async getPublicLandingBundle() {
    const now = Date.now();
    if (this.landingBundleCache && now < this.landingBundleCache.expiresAt) {
      return this.landingBundleCache.data;
    }
    const [sections, portfolios] = await Promise.all([
      this.findAllSections(),
      this.findAllPortfolios(),
    ]);
    const data = { sections, portfolios };
    this.landingBundleCache = { data, expiresAt: now + 15_000 };
    return data;
  }

  async onModuleInit() {
    try {
      const portfolioCount = await this.prisma.portfolioProject.count();
      if (portfolioCount === 0) {
        await this.prisma.portfolioProject.createMany({
          data: INITIAL_PORTFOLIO_PROJECTS,
        });
        this.logger.log('Seed awal proyek portofolio CMS berhasil dibuat.');
      }
    } catch (error) {
      this.logger.warn(
        `Gagal melakukan auto-seed proyek portofolio saat startup: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  findAllSections() {
    return this.prisma.landingContent.findMany({
      orderBy: { sectionKey: 'asc' },
    });
  }

  async findSectionByKey(sectionKey: string) {
    const normalized = sectionKey.trim().toUpperCase();
    const section = await this.prisma.landingContent.findUnique({
      where: { sectionKey: normalized },
    });
    if (!section) {
      throw new NotFoundException(
        `Konten CMS untuk section "${normalized}" tidak ditemukan.`,
      );
    }
    return section;
  }

  async upsertSection(dto: UpsertLandingContentDto) {
    const normalizedKey = dto.sectionKey.trim().toUpperCase();
    const section = await this.prisma.landingContent.upsert({
      where: { sectionKey: normalizedKey },
      update: {
        title: dto.title,
        subtitle: dto.subtitle ?? null,
        body: dto.body ?? null,
        mediaUrl: dto.mediaUrl ?? null,
      },
      create: {
        sectionKey: normalizedKey,
        title: dto.title,
        subtitle: dto.subtitle ?? null,
        body: dto.body ?? null,
        mediaUrl: dto.mediaUrl ?? null,
      },
    });
    this.invalidateLandingCache();
    this.eventsGateway.emitDataChanged({
      entity: 'cms',
      action: 'upsertSection',
      id: section.id,
    });
    return section;
  }

  async updateSectionById(id: string, dto: UpdateLandingContentDto) {
    const existing = await this.prisma.landingContent.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Section CMS ID "${id}" tidak ditemukan.`);
    }

    const updated = await this.prisma.landingContent.update({
      where: { id },
      data: {
        ...(dto.sectionKey
          ? { sectionKey: dto.sectionKey.trim().toUpperCase() }
          : {}),
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.subtitle !== undefined ? { subtitle: dto.subtitle } : {}),
        ...(dto.body !== undefined ? { body: dto.body } : {}),
        ...(dto.mediaUrl !== undefined ? { mediaUrl: dto.mediaUrl } : {}),
      },
    });
    this.invalidateLandingCache();
    this.eventsGateway.emitDataChanged({
      entity: 'cms',
      action: 'updateSection',
      id: updated.id,
    });
    return updated;
  }

  async removeSection(id: string) {
    const existing = await this.prisma.landingContent.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Section CMS ID "${id}" tidak ditemukan.`);
    }
    const deleted = await this.prisma.landingContent.delete({ where: { id } });
    this.invalidateLandingCache();
    this.eventsGateway.emitDataChanged({
      entity: 'cms',
      action: 'removeSection',
      id,
    });
    return deleted;
  }

  findAllPortfolios() {
    return this.prisma.portfolioProject.findMany({
      orderBy: [
        { displayOrder: 'asc' },
        { completedAt: 'desc' },
        { createdAt: 'desc' },
      ],
    });
  }

  async findPortfolioById(id: string) {
    const project = await this.prisma.portfolioProject.findUnique({
      where: { id },
    });
    if (!project) {
      throw new NotFoundException(
        `Proyek portofolio ID "${id}" tidak ditemukan.`,
      );
    }
    return project;
  }

  async createPortfolio(dto: CreatePortfolioProjectDto) {
    const created = await this.prisma.portfolioProject.create({
      data: {
        title: dto.title.trim(),
        category: dto.category?.trim() || 'Outdoor Media',
        sectorLabel: dto.sectorLabel?.trim() || null,
        specBadge: dto.specBadge?.trim() || null,
        clientName: dto.clientName?.trim() || null,
        location: dto.location?.trim() || null,
        description: dto.description.trim(),
        imageUrl: dto.imageUrl.trim(),
        isFeatured: dto.isFeatured ?? false,
        displayOrder: dto.displayOrder ?? 0,
        completedAt: dto.completedAt ? new Date(dto.completedAt) : null,
      },
    });
    this.invalidateLandingCache();
    this.eventsGateway.emitDataChanged({
      entity: 'cms',
      action: 'createPortfolio',
      id: created.id,
    });
    return created;
  }

  async updatePortfolio(id: string, dto: UpdatePortfolioProjectDto) {
    await this.findPortfolioById(id);
    const updated = await this.prisma.portfolioProject.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.category !== undefined
          ? { category: dto.category.trim() || 'Outdoor Media' }
          : {}),
        ...(dto.sectorLabel !== undefined
          ? { sectorLabel: dto.sectorLabel.trim() || null }
          : {}),
        ...(dto.specBadge !== undefined
          ? { specBadge: dto.specBadge.trim() || null }
          : {}),
        ...(dto.clientName !== undefined
          ? { clientName: dto.clientName.trim() || null }
          : {}),
        ...(dto.location !== undefined
          ? { location: dto.location.trim() || null }
          : {}),
        ...(dto.description !== undefined
          ? { description: dto.description.trim() }
          : {}),
        ...(dto.imageUrl !== undefined
          ? { imageUrl: dto.imageUrl.trim() }
          : {}),
        ...(dto.isFeatured !== undefined ? { isFeatured: dto.isFeatured } : {}),
        ...(dto.displayOrder !== undefined
          ? { displayOrder: dto.displayOrder }
          : {}),
        ...(dto.completedAt !== undefined
          ? { completedAt: dto.completedAt ? new Date(dto.completedAt) : null }
          : {}),
      },
    });
    this.invalidateLandingCache();
    this.eventsGateway.emitDataChanged({
      entity: 'cms',
      action: 'updatePortfolio',
      id: updated.id,
    });
    return updated;
  }

  async removePortfolio(id: string) {
    await this.findPortfolioById(id);
    const deleted = await this.prisma.portfolioProject.delete({ where: { id } });
    this.invalidateLandingCache();
    this.eventsGateway.emitDataChanged({
      entity: 'cms',
      action: 'removePortfolio',
      id,
    });
    return deleted;
  }
}

@Controller('cms')
export class CmsController {
  constructor(private readonly cmsService: CmsService) {}

  @Public()
  @Get('landing')
  @Header(
    'Cache-Control',
    'public, max-age=0, s-maxage=15, stale-while-revalidate=60',
  )
  getPublicLandingBundle() {
    return this.cmsService.getPublicLandingBundle();
  }

  @Public()
  @Get('sections')
  findAllSections() {
    return this.cmsService.findAllSections();
  }

  @Public()
  @Get('sections/:sectionKey')
  findSectionByKey(@Param('sectionKey') sectionKey: string) {
    return this.cmsService.findSectionByKey(sectionKey);
  }

  @Post('sections')
  @Roles(Role.ADMIN)
  upsertSection(@Body() dto: UpsertLandingContentDto) {
    return this.cmsService.upsertSection(dto);
  }

  @Put('sections/:sectionKey')
  @Roles(Role.ADMIN)
  putSectionByKey(
    @Param('sectionKey') sectionKey: string,
    @Body() dto: UpdateLandingContentDto,
  ) {
    return this.cmsService.upsertSection({
      sectionKey,
      title: dto.title ?? sectionKey.toUpperCase(),
      subtitle: dto.subtitle,
      body: dto.body,
      mediaUrl: dto.mediaUrl,
    });
  }

  @Patch('sections/:id')
  @Roles(Role.ADMIN)
  updateSectionById(
    @Param('id') id: string,
    @Body() dto: UpdateLandingContentDto,
  ) {
    return this.cmsService.updateSectionById(id, dto);
  }

  @Delete('sections/:id')
  @Roles(Role.ADMIN)
  removeSection(@Param('id') id: string) {
    return this.cmsService.removeSection(id);
  }

  @Public()
  @Get('portfolios')
  findAllPortfolios() {
    return this.cmsService.findAllPortfolios();
  }

  @Public()
  @Get('portfolios/:id')
  findPortfolioById(@Param('id') id: string) {
    return this.cmsService.findPortfolioById(id);
  }

  @Post('portfolios')
  @Roles(Role.ADMIN)
  createPortfolio(@Body() dto: CreatePortfolioProjectDto) {
    return this.cmsService.createPortfolio(dto);
  }

  @Patch('portfolios/:id')
  @Roles(Role.ADMIN)
  updatePortfolio(
    @Param('id') id: string,
    @Body() dto: UpdatePortfolioProjectDto,
  ) {
    return this.cmsService.updatePortfolio(id, dto);
  }

  @Delete('portfolios/:id')
  @Roles(Role.ADMIN)
  removePortfolio(@Param('id') id: string) {
    return this.cmsService.removePortfolio(id);
  }
}

@Module({
  controllers: [CmsController],
  providers: [CmsService],
  exports: [CmsService],
})
export class CmsModule {}
