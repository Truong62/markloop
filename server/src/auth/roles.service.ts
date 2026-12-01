import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { ROLE_NAME } from 'src/shared/constants/role.constants';

@Injectable()
export class RolesService {
  private clientRoleId: string | null = null;

  constructor(private readonly prismaService: PrismaService) {}

  async getClientRoleId(): Promise<string> {
    if (this.clientRoleId) return this.clientRoleId;

    const role = await this.prismaService.role.findUnique({ where: { name: ROLE_NAME.CLIENT } });
    if (!role) throw new InternalServerErrorException(`Role "${ROLE_NAME.CLIENT}" not seeded`);

    this.clientRoleId = role.id;
    return role.id;
  }
}
