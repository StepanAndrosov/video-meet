import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request, { Response } from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

interface TestUser {
  id: string;
  token: string;
}

interface MeetingBody {
  id: string;
  title: string;
  date: string;
  ownerId: string;
  participants: string[];
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function meetingOf(res: Response): MeetingBody {
  return res.body as MeetingBody;
}

function meetingsOf(res: Response): MeetingBody[] {
  return res.body as MeetingBody[];
}

function userIdFromToken(token: string): string {
  const [, payload] = token.split('.');
  return (
    JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub: string;
    }
  ).sub;
}

const sorted = (ids: string[]) => [...ids].sort();

describe('Meetings (e2e)', () => {
  let app: INestApplication<App>;

  const server = () => request(app.getHttpServer());
  const auth = (user: TestUser) => ({
    Authorization: `Bearer ${user.token}`,
  });

  const createMeeting = (user: TestUser, body: object) =>
    server().post('/meetings').set(auth(user)).send(body);
  const listMeetings = (user: TestUser) =>
    server().get('/meetings').set(auth(user));
  const getMeeting = (user: TestUser, id: string) =>
    server().get(`/meetings/${id}`).set(auth(user));

  // Each test registers its own users, so tests do not depend on each other
  // or on the state of the database.
  async function registerUser(): Promise<TestUser> {
    const res = await server()
      .post('/auth/register')
      .send({ login: `user-${randomUUID()}`, password: 'S3cret-password!' })
      .expect(201);
    const token = (res.body as { accessToken: string }).accessToken;
    return { id: userIdFromToken(token), token };
  }

  function meetingInput(overrides: object = {}) {
    return {
      title: 'Sprint planning',
      date: '2027-01-15T10:00:00.000Z',
      participants: [] as string[],
      ...overrides,
    };
  }

  async function createdMeeting(
    user: TestUser,
    overrides: object = {},
  ): Promise<MeetingBody> {
    const res = await createMeeting(user, meetingInput(overrides)).expect(201);
    return meetingOf(res);
  }

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('authentication', () => {
    it.each([
      ['POST /meetings', () => server().post('/meetings').send(meetingInput())],
      ['GET /meetings', () => server().get('/meetings')],
      ['GET /meetings/:id', () => server().get(`/meetings/${randomUUID()}`)],
    ])('%s returns 401 without a token', async (_route, send) => {
      await send().expect(401);
    });

    it('returns 401 for an invalid token', async () => {
      await server()
        .get('/meetings')
        .set('Authorization', 'Bearer not-a-valid-token')
        .expect(401);
    });
  });

  describe('POST /meetings', () => {
    it('creates a meeting owned by the current user', async () => {
      const owner = await registerUser();
      const [alice, bob] = await Promise.all([registerUser(), registerUser()]);
      const input = meetingInput({ participants: [alice.id, bob.id] });

      const res = await createMeeting(owner, input).expect(201);

      expect(meetingOf(res)).toEqual({
        id: expect.stringMatching(UUID_PATTERN) as string,
        title: input.title,
        date: input.date,
        ownerId: owner.id,
        participants: expect.any(Array) as string[],
      });
      expect(sorted(meetingOf(res).participants)).toEqual(
        sorted([alice.id, bob.id]),
      );
    });

    it('accepts a meeting without participants', async () => {
      const owner = await registerUser();

      const res = await createMeeting(
        owner,
        meetingInput({ participants: [] }),
      ).expect(201);

      expect(meetingOf(res).participants).toEqual([]);
    });

    it('trims the title', async () => {
      const owner = await registerUser();

      const meeting = await createdMeeting(owner, { title: '  Retro  ' });

      expect(meeting.title).toBe('Retro');
    });

    it('returns 400 when a participant does not exist', async () => {
      const owner = await registerUser();

      await createMeeting(
        owner,
        meetingInput({ participants: [randomUUID()] }),
      ).expect(400);
    });

    it.each([
      ['title is missing', { title: undefined }],
      ['title is empty', { title: '' }],
      ['title is only spaces', { title: '   ' }],
      ['title is not a string', { title: 123 }],
      ['title is longer than 200 characters', { title: 'a'.repeat(201) }],
      ['date is missing', { date: undefined }],
      ['date is not a date', { date: 'tomorrow' }],
      ['date is not a string', { date: 1736935200000 }],
      ['participants is missing', { participants: undefined }],
      ['participants is not an array', { participants: 'someone' }],
      ['a participant is not a UUID', { participants: ['not-a-uuid'] }],
      ['a participant is not a string', { participants: [123] }],
    ])('returns 400 when %s', async (_case, overrides) => {
      const owner = await registerUser();

      await createMeeting(owner, meetingInput(overrides)).expect(400);
    });

    it('returns 400 when the body is empty', async () => {
      const owner = await registerUser();

      await createMeeting(owner, {}).expect(400);
    });
  });

  describe('GET /meetings', () => {
    it('returns an empty list for a user without meetings', async () => {
      const user = await registerUser();

      const res = await listMeetings(user).expect(200);

      expect(res.body).toEqual([]);
    });

    it('returns meetings the user owns and meetings they are invited to', async () => {
      const user = await registerUser();
      const other = await registerUser();
      const owned = await createdMeeting(user, { title: 'Owned' });
      const invited = await createdMeeting(other, {
        title: 'Invited',
        participants: [user.id],
      });

      const res = await listMeetings(user).expect(200);

      expect(meetingsOf(res).map((m) => m.id)).toHaveLength(2);
      expect(meetingsOf(res)).toEqual(expect.arrayContaining([owned, invited]));
    });

    it('does not return meetings of other users', async () => {
      const user = await registerUser();
      const other = await registerUser();
      await createdMeeting(other, { title: 'Not yours' });

      const res = await listMeetings(user).expect(200);

      expect(res.body).toEqual([]);
    });

    it('sorts meetings by date, earliest first', async () => {
      const user = await registerUser();
      const later = await createdMeeting(user, {
        date: '2027-03-01T09:00:00.000Z',
      });
      const earlier = await createdMeeting(user, {
        date: '2027-01-01T09:00:00.000Z',
      });
      const middle = await createdMeeting(user, {
        date: '2027-02-01T09:00:00.000Z',
      });

      const res = await listMeetings(user).expect(200);

      expect(meetingsOf(res).map((m) => m.id)).toEqual([
        earlier.id,
        middle.id,
        later.id,
      ]);
    });
  });

  describe('GET /meetings/:id', () => {
    it('returns the meeting to its owner', async () => {
      const owner = await registerUser();
      const participant = await registerUser();
      const meeting = await createdMeeting(owner, {
        participants: [participant.id],
      });

      const res = await getMeeting(owner, meeting.id).expect(200);

      expect(meetingOf(res)).toEqual(meeting);
    });

    it('returns the meeting to a participant', async () => {
      const owner = await registerUser();
      const participant = await registerUser();
      const meeting = await createdMeeting(owner, {
        participants: [participant.id],
      });

      const res = await getMeeting(participant, meeting.id).expect(200);

      expect(meetingOf(res)).toEqual(meeting);
    });

    it('returns 404 when the meeting does not exist', async () => {
      const user = await registerUser();

      await getMeeting(user, randomUUID()).expect(404);
    });

    // A stranger gets the same answer as for a missing meeting, so the API
    // does not reveal which meeting ids exist.
    it('returns 404 to a user who is neither the owner nor a participant', async () => {
      const owner = await registerUser();
      const stranger = await registerUser();
      const meeting = await createdMeeting(owner);

      const notYours = await getMeeting(stranger, meeting.id).expect(404);
      const missing = await getMeeting(stranger, randomUUID()).expect(404);

      expect(notYours.body).toEqual(missing.body);
    });

    it('returns 400 when the id is not a UUID', async () => {
      const user = await registerUser();

      await getMeeting(user, 'not-a-uuid').expect(400);
    });
  });
});
