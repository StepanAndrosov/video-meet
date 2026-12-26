import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

interface TestUser {
  id: string;
  login: string;
  token: string;
}

function userIdFromToken(token: string): string {
  const [, payload] = token.split('.');
  return (
    JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub: string;
    }
  ).sub;
}

describe('Users (e2e)', () => {
  let app: INestApplication<App>;

  const server = () => request(app.getHttpServer());
  const auth = (user: TestUser) => ({
    Authorization: `Bearer ${user.token}`,
  });

  const getProfile = (user: TestUser) =>
    server().get('/users/me').set(auth(user));
  const updateProfile = (user: TestUser, body: object) =>
    server().patch('/users/me').set(auth(user)).send(body);

  async function registerUser(): Promise<TestUser> {
    const login = `user-${randomUUID()}`;
    const res = await server()
      .post('/auth/register')
      .send({ login, password: 'S3cret-password!' })
      .expect(201);
    const token = (res.body as { accessToken: string }).accessToken;
    return { id: userIdFromToken(token), login, token };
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
      ['GET /users/me', () => server().get('/users/me')],
      [
        'PATCH /users/me',
        () => server().patch('/users/me').send({ name: 'Anna' }),
      ],
    ])('%s returns 401 without a token', async (_route, send) => {
      await send().expect(401);
    });

    it('returns 401 when the user of the token was deleted', async () => {
      const user = await registerUser();
      await app.get(PrismaService).user.delete({ where: { id: user.id } });

      await getProfile(user).expect(401);
      await updateProfile(user, { name: 'Anna' }).expect(401);
    });
  });

  describe('GET /users/me', () => {
    // toEqual on the whole body: the password hash must not be there.
    it('returns the profile, without a name after registration', async () => {
      const user = await registerUser();

      const res = await getProfile(user).expect(200);

      expect(res.body).toEqual({ id: user.id, login: user.login, name: null });
    });
  });

  describe('PATCH /users/me', () => {
    it('saves the trimmed name', async () => {
      const user = await registerUser();
      const profile = { id: user.id, login: user.login, name: 'Анна Петрова' };

      const res = await updateProfile(user, {
        name: '  Анна Петрова  ',
      }).expect(200);

      expect(res.body).toEqual(profile);
      expect((await getProfile(user).expect(200)).body).toEqual(profile);
    });

    it.each([
      ['an empty string', ''],
      ['spaces', '   '],
    ])('clears the name with %s', async (_case, name) => {
      const user = await registerUser();
      await updateProfile(user, { name: 'Anna' }).expect(200);

      await updateProfile(user, { name }).expect(200);

      expect((await getProfile(user).expect(200)).body).toMatchObject({
        name: null,
      });
    });

    it('lets two users have the same name', async () => {
      const [first, second] = [await registerUser(), await registerUser()];

      await updateProfile(first, { name: 'Anna' }).expect(200);
      await updateProfile(second, { name: 'Anna' }).expect(200);
    });

    it('ignores the id of another user in the body', async () => {
      const [user, other] = [await registerUser(), await registerUser()];

      const res = await updateProfile(user, {
        id: other.id,
        login: other.login,
        name: 'Anna',
      }).expect(200);

      expect(res.body).toEqual({
        id: user.id,
        login: user.login,
        name: 'Anna',
      });
      expect((await getProfile(other).expect(200)).body).toEqual({
        id: other.id,
        login: other.login,
        name: null,
      });
    });

    it.each([
      ['the name is missing', {}],
      ['the name is not a string', { name: 123 }],
      ['the name is longer than 64 characters', { name: 'a'.repeat(65) }],
      ['the name has a line break', { name: 'Anna\nPetrova' }],
    ])('returns 400 when %s', async (_case, body) => {
      const user = await registerUser();

      await updateProfile(user, body).expect(400);
    });
  });
});
