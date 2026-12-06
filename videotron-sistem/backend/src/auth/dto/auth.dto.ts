import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Matches,
  MinLength,
} from 'class-validator';

export class LoginDto {
  @IsString()
  @IsNotEmpty({ message: 'Username atau email wajib diisi.' })
  username: string;

  @IsString()
  @IsNotEmpty({ message: 'Password wajib diisi.' })
  password: string;
}

export class VerifyTwoFactorDto {
  @IsString()
  @IsNotEmpty({ message: 'Token sesi 2FA (tempToken) wajib diisi.' })
  tempToken: string;

  @IsString()
  @Length(6, 6, { message: 'Kode OTP harus terdiri dari 6 digit angka.' })
  @Matches(/^\d{6}$/, { message: 'Kode OTP hanya boleh berisi 6 digit angka.' })
  otpCode: string;
}

export class ResendTwoFactorDto {
  @IsString()
  @IsNotEmpty({ message: 'Token sesi 2FA (tempToken) wajib diisi.' })
  tempToken: string;
}

export class RefreshTokenDto {
  @IsOptional()
  @IsString()
  refreshToken?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[0-9a-f-]{36}$/i, { message: 'Format sid tidak valid.' })
  sid?: string;
}

export class ChangeOwnPasswordDto {
  @IsString()
  @IsNotEmpty({ message: 'Password saat ini wajib diisi.' })
  currentPassword: string;

  @IsString()
  @IsNotEmpty({ message: 'Password baru wajib diisi.' })
  @MinLength(6, { message: 'Password baru minimal 6 karakter.' })
  newPassword: string;
}
