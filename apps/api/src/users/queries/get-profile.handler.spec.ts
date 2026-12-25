import { UnauthorizedException } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { GetProfileHandler } from './get-profile.handler.js';
import { GetProfileQuery } from './get-profile.query.js';

describe('GetProfileHandler', () => {
  const findUnique = vi.fn();
  const handler = new GetProfileHandler({
    user: { findUnique },
  } as unknown as PrismaService);

  beforeEach(() => {
    findUnique.mockReset();
  });

  it('reads the profile of the user without the password hash', async () => {
    const profile = { id: 'user-id', login: 'anna', name: 'Anna' };
    findUnique.mockResolvedValue(profile);

    await expect(
      handler.execute(new GetProfileQuery('user-id')),
    ).resolves.toEqual(profile);
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: 'user-id' },
      select: { id: true, login: true, name: true },
    });
  });

  it('throws 401 when the user of the token no longer exists', async () => {
    findUnique.mockResolvedValue(null);

    await expect(
      handler.execute(new GetProfileQuery('user-id')),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
