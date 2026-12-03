import { Query } from '@nestjs/cqrs';

/** `true` when every id belongs to a user; ids must be unique. */
export class UsersExistQuery extends Query<boolean> {
  constructor(readonly ids: string[]) {
    super();
  }
}
