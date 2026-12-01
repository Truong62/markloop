import { Injectable } from '@nestjs/common';
import { type FeatureRequestStatus, Prisma } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';

const authorSelect = { id: true, name: true, avatar: true } satisfies Prisma.UserSelect;

const adminInclude = {
  user: { select: authorSelect },
  _count: { select: { votes: true, comments: true } },
} satisfies Prisma.FeatureRequestInclude;

export type AdminFeatureRequestRow = Prisma.FeatureRequestGetPayload<{ include: typeof adminInclude }>;

export type AdminFeatureRequestListParams = {
  page: number;
  pageSize: number;
  sortBy?: 'createdAt' | 'votes' | 'status';
  sortDir: 'asc' | 'desc';
  status?: FeatureRequestStatus;
  published?: boolean;
};

@Injectable()
export class AdminFeatureRequestRepo {
  constructor(private readonly prismaService: PrismaService) {}

  async findMany(
    params: AdminFeatureRequestListParams,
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
        skip: (params.page - 1) * params.pageSize,
        take: params.pageSize,
      }),
      this.prismaService.featureRequest.count({ where }),
    ]);
    return { rows, total };
  }

  findById(id: string): Promise<AdminFeatureRequestRow | null> {
    return this.prismaService.featureRequest.findUnique({ where: { id }, include: adminInclude });
  }

  create(data: {
    userId: string;
    title: string;
    description: string;
    status?: FeatureRequestStatus;
    isPublished?: boolean;
  }): Promise<AdminFeatureRequestRow> {
    return this.prismaService.featureRequest.create({ data, include: adminInclude });
  }

  update(
    id: string,
    data: {
      title?: string;
      description?: string;
      status?: FeatureRequestStatus;
      isPublished?: boolean;
    },
  ): Promise<AdminFeatureRequestRow> {
    return this.prismaService.featureRequest.update({ where: { id }, data, include: adminInclude });
  }

  delete(id: string): Promise<{ id: string }> {
    return this.prismaService.featureRequest.delete({ where: { id }, select: { id: true } });
  }
}
