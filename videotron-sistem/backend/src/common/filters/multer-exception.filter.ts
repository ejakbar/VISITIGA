import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';
import { MulterError } from 'multer';

@Catch(MulterError)
export class MulterExceptionFilter implements ExceptionFilter {
  catch(exception: MulterError, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let message = `Kesalahan unggah berkas: ${exception.message}`;
    if (exception.code === 'LIMIT_FILE_SIZE') {
      message = 'Ukuran berkas melebihi batas maksimal 5MB.';
    } else if (exception.code === 'LIMIT_UNEXPECTED_FILE') {
      message = `Field berkas tidak dikenali: ${exception.field ?? 'file'}.`;
    }

    response.status(HttpStatus.BAD_REQUEST).json({
      statusCode: HttpStatus.BAD_REQUEST,
      error: 'Bad Request',
      message,
    });
  }
}
