import { PartialType } from '@nestjs/mapped-types';
import { IsNotEmpty, IsString, MinLength } from 'class-validator';
import { CreateUserDto } from './create-user.dto';

export class UpdateUserDto extends PartialType(CreateUserDto) {}

export class ChangeUserPasswordDto {
  @IsString()
  @IsNotEmpty({ message: 'Password baru wajib diisi.' })
  @MinLength(6, { message: 'Password baru minimal 6 karakter.' })
  newPassword: string;
}
