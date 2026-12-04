import { Injectable } from '@nestjs/common';
import type { Prisma } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { userBasicSelect } from 'src/shared/repository/select';
import { toSkipTake } from './admin-pagination';
import type {
  AdminCreateFeatureRequestDTO,
  AdminFeatureRequestListQueryDTO,
  AdminUpdateFeatureRequestDTO,
} from './admin.dto';

const adminInclude = {
  user: { select: userBasicSelect },
  _count: { select: { votes: true, comments: true } },
} satisfies Prisma.FeatureRequestInclude;

export type AdminFeatureRequestRow = Prisma.FeatureRequestGetPayload<{ include: typeof adminInclude }>;

@Injectable()
export class AdminFeatureRequestRepo {
  constructor(private readonly prismaService: PrismaService) {}

  async findMany(
    params: AdminFeatureRequestListQueryDTO,
  ): Promise<{ rows: AdminFeatureRequestRow[]; total: number }> {
    const where: Prisma.FeatureRequestWhereInput = {
      ...(params.status ? { status: params.status } : {}),
      ...(params.published !== undefined ? { isPublished: params.published } : {}),
    };
    const orderBy: Prisma.FeatureRequestOrderByWithRelationInput =
      params.sortBy === 'votes'
        ? { votes: { _count: params.sortDir } }
        : params.sortBy === 'status'
          ? { status: params.sortDir }
          : { createdAt: params.sortDir };

    const [rows, total] = await Promise.all([
      this.prismaService.featureRequest.findMany({
        where,
        include: adminInclude,
        orderBy,
        ...toSkipTake(params),
      }),
      this.prismaService.featureRequest.count({ where }),
    ]);
    return { rows, total };
  }

  findById(id: string): Promise<AdminFeatureRequestRow | null> {
    return this.prismaService.featureRequest.findUnique({ where: { id }, include: adminInclude });
  }

  create(data: AdminCreateFeatureRequestDTO & { userId: string }): Promise<AdminFeatureRequestRow> {
    return this.prismaService.featureRequest.create({ data, include: adminInclude });
  }

  update(id: string, data: AdminUpdateFeatureRequestDTO): Promise<AdminFeatureRequestRow> {
    return this.prismaService.featureRequest.update({ where: { id }, data, include: adminInclude });
  }

  delete(id: string): Promise<{ id: string }> {
    return this.prismaService.featureRequest.delete({ where: { id }, select: { id: true } });
  }
}
