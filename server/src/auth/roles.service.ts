import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ROLE_NAME } from 'src/shared/constants/role.constants';
import { AuthRepository } from './auth.repo';

@Injectable()
export class RolesService {
  private clientRoleId: string | null = null;

  constructor(private readonly authRepository: AuthRepository) {}

  async getClientRoleId(): Promise<string> {
    if (this.clientRoleId) return this.clientRoleId;

    const role = await this.authRepository.findRoleByName(ROLE_NAME.CLIENT);
    if (!role) throw new InternalServerErrorException(`Role "${ROLE_NAME.CLIENT}" not seeded`);

    this.clientRoleId = role.id;
    return role.id;
  }
}
