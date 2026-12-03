import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request, { Response } from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

interface Credentials {
  login: string;
  password: string;
}

interface JwtPayload {
  sub: string;
  login: string;
  iat: number;
  exp: number;
}

const JWT_PATTERN = /^[\w-]+\.[\w-]+\.[\w-]+$/;

interface AuthResponseBody {
  accessToken: string;
}

function bodyOf(res: Response): AuthResponseBody {
  return res.body as AuthResponseBody;
}

function decodeJwtPayload(token: string): JwtPayload {
  const [, payload] = token.split('.');
  return JSON.parse(
    Buffer.from(payload, 'base64url').toString('utf8'),
  ) as JwtPayload;
}

// Each test gets its own login, so tests do not depend on each other
// or on the state of the database.
function uniqueCredentials(): Credentials {
  return {
    login: `user-${randomUUID()}`,
    password: 'S3cret-password!',
  };
}

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;

  const register = (body: object) =>
    request(app.getHttpServer()).post('/auth/register').send(body);
  const login = (body: object) =>
    request(app.getHttpServer()).post('/auth/login').send(body);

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

  describe('POST /auth/register', () => {
    it('creates a user and returns a JWT', async () => {
      const credentials = uniqueCredentials();

      const res = await register(credentials).expect(201);

      expect(bodyOf(res)).toEqual({
        accessToken: expect.any(String) as string,
      });
      expect(bodyOf(res).accessToken).toMatch(JWT_PATTERN);

      const payload = decodeJwtPayload(bodyOf(res).accessToken);
      expect(payload.sub).toEqual(expect.any(String));
      expect(payload.login).toBe(credentials.login);
      expect(payload.exp).toBeGreaterThan(payload.iat);
    });

    it('does not return the password', async () => {
      const credentials = uniqueCredentials();

      const res = await register(credentials).expect(201);

      expect(JSON.stringify(res.body)).not.toContain(credentials.password);
    });

    it('rejects a login that is already taken with 409', async () => {
      const credentials = uniqueCredentials();
      await register(credentials).expect(201);

      await register({ ...credentials, password: 'Another-password1' }).expect(
        409,
      );
    });

    it.each([
      ['login is missing', { password: 'S3cret-password!' }],
      ['password is missing', { login: 'some-user' }],
      ['login is empty', { login: '', password: 'S3cret-password!' }],
      ['password is empty', { login: 'some-user', password: '' }],
      ['login is not a string', { login: 123, password: 'S3cret-password!' }],
      ['password is not a string', { login: 'some-user', password: 123 }],
      ['body is empty', {}],
    ])('returns 400 when %s', async (_case, body) => {
      await register(body).expect(400);
    });
  });

  describe('POST /auth/login', () => {
    it('returns a JWT for a registered user', async () => {
      const credentials = uniqueCredentials();
      await register(credentials).expect(201);

      const res = await login(credentials).expect(200);

      expect(bodyOf(res)).toEqual({
        accessToken: expect.any(String) as string,
      });
      expect(bodyOf(res).accessToken).toMatch(JWT_PATTERN);
      expect(decodeJwtPayload(bodyOf(res).accessToken).login).toBe(
        credentials.login,
      );
    });

    it('identifies the same user as registration did', async () => {
      const credentials = uniqueCredentials();
      const registered = await register(credentials).expect(201);

      const loggedIn = await login(credentials).expect(200);

      expect(decodeJwtPayload(bodyOf(loggedIn).accessToken).sub).toBe(
        decodeJwtPayload(bodyOf(registered).accessToken).sub,
      );
    });

    it('returns 401 for a wrong password', async () => {
      const credentials = uniqueCredentials();
      await register(credentials).expect(201);

      await login({ ...credentials, password: 'Wrong-password1' }).expect(401);
    });

    it('returns 401 for a login that does not exist', async () => {
      await login(uniqueCredentials()).expect(401);
    });

    it('gives the same answer for an unknown login and a wrong password', async () => {
      const credentials = uniqueCredentials();
      await register(credentials).expect(201);

      const wrongPassword = await login({
        ...credentials,
        password: 'Wrong-password1',
      }).expect(401);
      const unknownLogin = await login(uniqueCredentials()).expect(401);

      expect(wrongPassword.body).toEqual(unknownLogin.body);
    });

    it.each([
      ['login is missing', { password: 'S3cret-password!' }],
      ['password is missing', { login: 'some-user' }],
      ['login is empty', { login: '', password: 'S3cret-password!' }],
      ['password is empty', { login: 'some-user', password: '' }],
      ['body is empty', {}],
    ])('returns 400 when %s', async (_case, body) => {
      await login(body).expect(400);
    });
  });
});
