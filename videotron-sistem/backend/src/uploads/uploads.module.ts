import {
  BadRequestException,
  Controller,
  Module,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import {
  assertValidUploadedImageFile,
  buildUploadedPhotoPath,
  createPhotoMulterOptions,
} from '../common/utils/multer-photo.config';

const ALLOWED_FOLDERS = new Set(['tickets', 'cms']);

@Controller('uploads')
export class UploadsController {
  @Post('photo')
  @Roles(Role.ADMIN, Role.PIC, Role.GUDANG)
  @UseInterceptors(FileInterceptor('file', createPhotoMulterOptions('tickets')))
  async uploadTicketPhoto(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Query('category') category?: string,
  ) {
    if (!file) {
      throw new BadRequestException(
        'Berkas foto wajib dilampirkan pada field "file" (.jpg, .jpeg, .png maks 5MB).',
      );
    }
    await assertValidUploadedImageFile(file);

    const folder =
      category && ALLOWED_FOLDERS.has(category) ? 'tickets' : 'tickets';
    const relativeUrl = buildUploadedPhotoPath(file.filename, folder);

    return {
      filename: file.filename,
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      url: relativeUrl,
    };
  }

  @Post('cms')
  @Roles(Role.ADMIN)
  @UseInterceptors(FileInterceptor('file', createPhotoMulterOptions('cms')))
  async uploadCmsPhoto(@UploadedFile() file: Express.Multer.File | undefined) {
    if (!file) {
      throw new BadRequestException(
        'Berkas gambar CMS wajib dilampirkan pada field "file" (.jpg, .jpeg, .png maks 5MB).',
      );
    }
    await assertValidUploadedImageFile(file);

    return {
      filename: file.filename,
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      url: buildUploadedPhotoPath(file.filename, 'cms'),
    };
  }
}

@Module({
  controllers: [UploadsController],
})
export class UploadsModule {}
