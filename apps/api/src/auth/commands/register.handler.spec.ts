import { ConflictException } from '@nestjs/common';
import type { CommandBus } from '@nestjs/cqrs';
import { CreateUserCommand } from '../../users/commands/create-user.command.js';
import { LoginTakenError } from '../../users/users.errors.js';
import type { AccessTokenIssuer } from '../access-token-issuer.js';
import type { PasswordHasher } from '../password-hasher.js';
import { RegisterCommand } from './register.command.js';
import { RegisterHandler } from './register.handler.js';

describe('RegisterHandler', () => {
  const execute = vi.fn();
  const issue = vi.fn();
  const handler = new RegisterHandler(
    { execute } as unknown as CommandBus,
    { hash: () => Promise.resolve('hash') } as unknown as PasswordHasher,
    { issue } as unknown as AccessTokenIssuer,
  );

  beforeEach(() => {
    execute.mockReset();
    issue.mockReset().mockResolvedValue({ accessToken: 'token' });
  });

  it('creates the user with the hashed password and issues a token', async () => {
    const user = { id: 'user-id', login: 'alice' };
    execute.mockResolvedValue(user);

    await expect(
      handler.execute(new RegisterCommand('alice', 'S3cret-password!')),
    ).resolves.toEqual({ accessToken: 'token' });
    expect(execute).toHaveBeenCalledWith(
      new CreateUserCommand('alice', 'hash'),
    );
    expect(issue).toHaveBeenCalledWith(user);
  });

  it('turns a taken login into 409', async () => {
    execute.mockRejectedValue(new LoginTakenError('alice'));

    await expect(
      handler.execute(new RegisterCommand('alice', 'S3cret-password!')),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
