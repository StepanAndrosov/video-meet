import { UnauthorizedException } from '@nestjs/common';
import type { QueryBus } from '@nestjs/cqrs';
import { GetUserByLoginQuery } from '../../users/queries/get-user-by-login.query.js';
import type { AccessTokenIssuer } from '../access-token-issuer.js';
import type { PasswordHasher } from '../password-hasher.js';
import { LoginCommand } from './login.command.js';
import { LoginHandler } from './login.handler.js';

describe('LoginHandler', () => {
  const execute = vi.fn();
  const verify = vi.fn();
  const issue = vi.fn();
  const handler = new LoginHandler(
    { execute } as unknown as QueryBus,
    { verify } as unknown as PasswordHasher,
    { issue } as unknown as AccessTokenIssuer,
  );
  const user = { id: 'user-id', login: 'alice', passwordHash: 'hash' };

  beforeEach(() => {
    execute.mockReset();
    verify.mockReset();
    issue.mockReset().mockResolvedValue({ accessToken: 'token' });
  });

  it('issues a token for the right password', async () => {
    execute.mockResolvedValue(user);
    verify.mockResolvedValue(true);

    await expect(
      handler.execute(new LoginCommand('alice', 'S3cret-password!')),
    ).resolves.toEqual({ accessToken: 'token' });
    expect(execute).toHaveBeenCalledWith(new GetUserByLoginQuery('alice'));
    expect(verify).toHaveBeenCalledWith('S3cret-password!', 'hash');
  });

  it('returns 401 for a wrong password', async () => {
    execute.mockResolvedValue(user);
    verify.mockResolvedValue(false);

    await expect(
      handler.execute(new LoginCommand('alice', 'wrong')),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(issue).not.toHaveBeenCalled();
  });

  it('still verifies a password for an unknown login, then returns 401', async () => {
    execute.mockResolvedValue(null);
    verify.mockResolvedValue(false);

    await expect(
      handler.execute(new LoginCommand('nobody', 'S3cret-password!')),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(verify).toHaveBeenCalledWith('S3cret-password!', undefined);
  });
});
