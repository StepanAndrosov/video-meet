import { UnauthorizedException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { UpdateProfileCommand } from './update-profile.command.js';
import { UpdateProfileHandler } from './update-profile.handler.js';

describe('UpdateProfileHandler', () => {
  const update = vi.fn();
  const handler = new UpdateProfileHandler({
    user: { update },
  } as unknown as PrismaService);

  beforeEach(() => {
    update.mockReset();
  });

  it.each([
    ['saves the name', 'Anna', 'Anna'],
    ['stores an empty name as null', '', null],
  ])('%s', async (_case, name, stored) => {
    const profile = { id: 'user-id', login: 'anna', name: stored };
    update.mockResolvedValue(profile);

    await expect(
      handler.execute(new UpdateProfileCommand('user-id', name)),
    ).resolves.toEqual(profile);
    expect(update).toHaveBeenCalledWith({
      where: { id: 'user-id' },
      data: { name: stored },
      select: { id: true, login: true, name: true },
    });
  });

  it('throws 401 when the user of the token no longer exists', async () => {
    update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Record not found', {
        code: 'P2025',
        clientVersion: 'test',
      }),
    );

    await expect(
      handler.execute(new UpdateProfileCommand('user-id', 'Anna')),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('passes other database errors on', async () => {
    const error = new Error('connection lost');
    update.mockRejectedValue(error);

    await expect(
      handler.execute(new UpdateProfileCommand('user-id', 'Anna')),
    ).rejects.toBe(error);
  });
});
