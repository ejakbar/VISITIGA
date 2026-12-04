import {
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { PartialType } from '@nestjs/mapped-types';
import { Role } from '@prisma/client';
import {
  IsDateString,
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

export class CreatePortfolioProjectDto {
  @IsString()
  @IsNotEmpty({ message: 'Judul proyek portofolio wajib diisi.' })
  title: string;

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
  @IsDateString()
  completedAt?: string;
}

export class UpdatePortfolioProjectDto extends PartialType(
  CreatePortfolioProjectDto,
) {}

@Injectable()
export class CmsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventsGateway: EventsGateway,
  ) {}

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
    this.eventsGateway.emitDataChanged({
      entity: 'cms',
      action: 'removeSection',
      id,
    });
    return deleted;
  }

  findAllPortfolios() {
    return this.prisma.portfolioProject.findMany({
      orderBy: [{ completedAt: 'desc' }, { createdAt: 'desc' }],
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
        title: dto.title,
        clientName: dto.clientName ?? null,
        location: dto.location ?? null,
        description: dto.description,
        imageUrl: dto.imageUrl,
        completedAt: dto.completedAt ? new Date(dto.completedAt) : null,
      },
    });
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
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.clientName !== undefined ? { clientName: dto.clientName } : {}),
        ...(dto.location !== undefined ? { location: dto.location } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description }
          : {}),
        ...(dto.imageUrl !== undefined ? { imageUrl: dto.imageUrl } : {}),
        ...(dto.completedAt !== undefined
          ? { completedAt: dto.completedAt ? new Date(dto.completedAt) : null }
          : {}),
      },
    });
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
  async getPublicLandingBundle() {
    const [sections, portfolios] = await Promise.all([
      this.cmsService.findAllSections(),
      this.cmsService.findAllPortfolios(),
    ]);
    return { sections, portfolios };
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
