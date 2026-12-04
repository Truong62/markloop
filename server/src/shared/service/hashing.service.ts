import { Injectable } from '@nestjs/common';
import { compare, hash } from 'bcrypt';

const BCRYPT_SALT_ROUNDS = 10;

@Injectable()
export class HashingService {
  async hashPassword(password: string): Promise<string> {
    return hash(password, BCRYPT_SALT_ROUNDS);
  }

  async comparePassword(password: string, hashed: string): Promise<boolean> {
    return compare(password, hashed);
  }
}
