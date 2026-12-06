import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { normalizeBranchCode } from '../branches/branches.module';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { ChangeUserPasswordDto, UpdateUserDto } from './dto/update-user.dto';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @Roles(Role.SUPER_ADMIN)
  create(@Body() createUserDto: CreateUserDto) {
    return this.usersService.create(createUserDto);
  }

  @Get()
  @Roles(Role.SUPER_ADMIN)
  findAll(@Query('role') role?: Role, @Query('branch') branch?: string) {
    const validRole =
      role && Object.values(Role).includes(role) ? role : undefined;
    const validBranch =
      branch?.trim() ? normalizeBranchCode(branch) || undefined : undefined;
    return this.usersService.findAll(validRole, validBranch);
  }

  @Get('pics')
  @Roles(Role.ADMIN, Role.PIC)
  findAllPics(@Query('branch') branch?: string) {
    const validBranch =
      branch?.trim() ? normalizeBranchCode(branch) || undefined : undefined;
    return this.usersService.findAllPics(validBranch);
  }

  @Get(':id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.GUDANG, Role.PIC)
  findOne(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    if (user.role !== Role.SUPER_ADMIN && user.id !== id) {
      throw new ForbiddenException(
        'Anda hanya diizinkan melihat profil akun Anda sendiri.',
      );
    }
    return this.usersService.findOne(id);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN)
  update(@Param('id') id: string, @Body() updateUserDto: UpdateUserDto) {
    return this.usersService.update(id, updateUserDto);
  }

  @Patch(':id/password')
  @Roles(Role.SUPER_ADMIN)
  changePassword(
    @Param('id') id: string,
    @Body() dto: ChangeUserPasswordDto,
  ) {
    return this.usersService.changePassword(id, dto.newPassword);
  }

  @Patch(':id/unlock')
  @Roles(Role.SUPER_ADMIN)
  unlockAccount(@Param('id') id: string) {
    return this.usersService.unlockAccount(id);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN)
  remove(@Param('id') id: string) {
    return this.usersService.remove(id);
  }
}
