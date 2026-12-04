import { Branch, Role } from '@prisma/client';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';

export class CreateUserDto {
  @IsString()
  @IsNotEmpty({ message: 'Nama lengkap wajib diisi.' })
  name: string;

  @IsString()
  @IsNotEmpty({ message: 'Username wajib diisi.' })
  username: string;

  @IsEmail({}, { message: 'Alamat email wajib valid untuk pengiriman OTP 2FA.' })
  @IsNotEmpty({ message: 'Email wajib diisi.' })
  email: string;

  @IsString()
  @MinLength(6, { message: 'Password minimal 6 karakter.' })
  password: string;

  @IsOptional()
  @IsEnum(Role, {
    message: 'Peran (role) harus salah satu dari SUPER_ADMIN, ADMIN, GUDANG, atau PIC.',
  })
  role?: Role;

  @IsOptional()
  @IsEnum(Branch, {
    message: 'Cabang harus salah satu dari BANDUNG, JAKARTA, YOGYAKARTA, atau SURABAYA.',
  })
  branch?: Branch;
}
