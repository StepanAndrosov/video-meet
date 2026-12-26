import { UnauthorizedException } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { profileSelect } from '../profile.select.js';
import type { ProfileResponse } from '../users.schemas.js';
import { UpdateProfileCommand } from './update-profile.command.js';

@CommandHandler(UpdateProfileCommand)
export class UpdateProfileHandler implements ICommandHandler<UpdateProfileCommand> {
  constructor(private readonly prisma: PrismaService) {}

  async execute({
    userId,
    name,
  }: UpdateProfileCommand): Promise<ProfileResponse> {
    try {
      return await this.prisma.user.update({
        where: { id: userId },
        data: { name: name || null },
        select: profileSelect,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        // The token outlived its user
        throw new UnauthorizedException();
      }
      throw error;
    }
  }
}
