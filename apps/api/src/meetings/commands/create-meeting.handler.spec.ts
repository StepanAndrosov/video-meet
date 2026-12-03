import { BadRequestException } from '@nestjs/common';
import type { QueryBus } from '@nestjs/cqrs';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { UsersExistQuery } from '../../users/queries/users-exist.query.js';
import { CreateMeetingCommand } from './create-meeting.command.js';
import { CreateMeetingHandler } from './create-meeting.handler.js';

const OWNER = '00000000-0000-4000-8000-000000000001';
const ALICE = '00000000-0000-4000-8000-000000000002';
const BOB = '00000000-0000-4000-8000-000000000003';

interface CreateArgs {
  data: {
    title: string;
    date: Date;
    ownerId: string;
    participants: { create: { userId: string }[] };
  };
}

describe('CreateMeetingHandler', () => {
  const create = vi.fn<(args: CreateArgs) => Promise<unknown>>();
  const execute = vi.fn();
  const handler = new CreateMeetingHandler(
    { meeting: { create } } as unknown as PrismaService,
    { execute } as unknown as QueryBus,
  );

  beforeEach(() => {
    create.mockReset().mockImplementation(({ data }: CreateArgs) =>
      Promise.resolve({
        id: 'meeting-id',
        title: data.title,
        date: data.date,
        ownerId: data.ownerId,
        participants: data.participants.create,
      }),
    );
    execute.mockReset().mockResolvedValue(true);
  });

  it('drops the owner and repeated ids from the participants', async () => {
    const meeting = await handler.execute(
      new CreateMeetingCommand(OWNER, 'Standup', '2027-01-15T13:00:00+03:00', [
        ALICE,
        OWNER,
        BOB,
        ALICE,
      ]),
    );

    expect(execute).toHaveBeenCalledWith(new UsersExistQuery([ALICE, BOB]));
    expect(meeting).toEqual({
      id: 'meeting-id',
      title: 'Standup',
      date: '2027-01-15T10:00:00.000Z',
      ownerId: OWNER,
      participants: [ALICE, BOB],
    });
  });

  it('rejects a participant that does not exist and creates nothing', async () => {
    execute.mockResolvedValue(false);

    await expect(
      handler.execute(
        new CreateMeetingCommand(OWNER, 'Standup', '2027-01-15T10:00:00Z', [
          ALICE,
        ]),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(create).not.toHaveBeenCalled();
  });
});
