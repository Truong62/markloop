import { Injectable } from '@nestjs/common';
import { Prisma, type Project } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { VersionStatus } from 'src/shared/constants/version.constants';
import { userBasicSelect } from 'src/shared/repository/select';

const authorSelect = { select: userBasicSelect };

const versionInclude = {
  author: authorSelect,
  reviewedBy: authorSelect,
} satisfies Prisma.VersionInclude;

export type VersionWithAuthors = Prisma.VersionGetPayload<{
  include: typeof versionInclude;
}>;

export interface CreateVersionData {
  projectId: string;
  name?: string;
  htmlUrl: string;
  htmlHash?: string;
  cssUrl?: string | null;
  scssUrl?: string | null;
  cssLang?: string | null;
  authorId?: string | null;
  // When set: create the version directly as APPROVED and publish it live immediately (project.autoApprove). reviewedById null = system/AI.
  autoApprove?: { reviewedById: string | null };
}

export interface VersionReview {
  reviewedById: string;
  reviewedAt: Date;
  reviewNote?: string;
}

const MAX_VERSION_NUMBER_ATTEMPTS = 5;

async function publishToProject(tx: Prisma.TransactionClient, version: VersionWithAuthors): Promise<void> {
  if (!version.htmlUrl) return;
  await tx.project.update({
    where: { id: version.projectId },
    data: {
      prototypeUrl: version.htmlUrl,
      cssUrl: version.cssUrl ?? null,
      scssUrl: version.scssUrl ?? null,
      cssLang: version.cssLang ?? null,
    },
  });
}

@Injectable()
export class VersionRepository {
  constructor(private readonly prismaService: PrismaService) {}

  findProject(id: string): Promise<Project | null> {
    return this.prismaService.project.findUnique({ where: { id } });
  }

  findManyByProject(projectId: string): Promise<VersionWithAuthors[]> {
    return this.prismaService.version.findMany({
      where: { projectId },
      include: versionInclude,
      orderBy: { n: 'desc' },
    });
  }

  findById(id: string): Promise<VersionWithAuthors | null> {
    return this.prismaService.version.findUnique({ where: { id }, include: versionInclude });
  }

  async createNext(data: CreateVersionData): Promise<VersionWithAuthors> {
    for (let attempt = 0; attempt < MAX_VERSION_NUMBER_ATTEMPTS; attempt++) {
      try {
        return await this.prismaService.$transaction((tx) => this.createNextTx(tx, data));
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') continue;
        throw e;
      }
    }
    throw new Prisma.PrismaClientKnownRequestError('Could not allocate version number', {
      code: 'P2002',
      clientVersion: Prisma.prismaVersion.client,
    });
  }

  async createNextTx(tx: Prisma.TransactionClient, data: CreateVersionData): Promise<VersionWithAuthors> {
    const last = await tx.version.findFirst({
      where: { projectId: data.projectId },
      orderBy: { n: 'desc' },
      select: { n: true },
    });
    const version = await tx.version.create({
      data: {
        projectId: data.projectId,
        n: (last?.n ?? 0) + 1,
        name: data.name,
        status: data.autoApprove ? VersionStatus.APPROVED : undefined,
        htmlUrl: data.htmlUrl,
        htmlHash: data.htmlHash,
        cssUrl: data.cssUrl ?? null,
        scssUrl: data.scssUrl ?? null,
        cssLang: data.cssLang ?? null,
        authorId: data.authorId ?? null,
        reviewedById: data.autoApprove ? data.autoApprove.reviewedById : null,
        reviewedAt: data.autoApprove ? new Date() : null,
      },
      include: versionInclude,
    });
    if (data.autoApprove) await publishToProject(tx, version);
    return version;
  }

  // DRAFT → REVIEW only when the row is still DRAFT (mirrors updateStatusIfInReview): a stale duplicate
  // submit must not demote an already-APPROVED/DENIED version. null = the version was no longer DRAFT.
  async submitIfDraft(id: string): Promise<VersionWithAuthors | null> {
    const { count } = await this.prismaService.version.updateMany({
      where: { id, status: VersionStatus.DRAFT },
      data: { status: VersionStatus.REVIEW },
    });
    if (count === 0) return null;
    return this.findById(id);
  }

  private async updateStatusIfInReview(
    tx: Prisma.TransactionClient,
    id: string,
    status: VersionStatus,
    review: VersionReview,
  ): Promise<VersionWithAuthors | null> {
    const { count } = await tx.version.updateMany({
      where: { id, status: VersionStatus.REVIEW },
      data: {
        status,
        reviewedById: review.reviewedById,
        reviewedAt: review.reviewedAt,
        reviewNote: review.reviewNote,
      },
    });
    if (count === 0) return null;
    return tx.version.findUnique({ where: { id }, include: versionInclude });
  }

  approveAndPublish(id: string, review: VersionReview): Promise<VersionWithAuthors | null> {
    return this.prismaService.$transaction(async (tx) => {
      const version = await this.updateStatusIfInReview(tx, id, VersionStatus.APPROVED, review);
      if (!version) return null;
      await publishToProject(tx, version);
      return version;
    });
  }

  denyIfInReview(id: string, review: VersionReview): Promise<VersionWithAuthors | null> {
    return this.prismaService.$transaction((tx) =>
      this.updateStatusIfInReview(tx, id, VersionStatus.DENIED, review),
    );
  }
}
