export class LoginTakenError extends Error {
  constructor(login: string) {
    super(`Login "${login}" is already taken`);
    this.name = 'LoginTakenError';
  }
}
