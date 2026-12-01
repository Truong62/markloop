import { Injectable } from '@nestjs/common';
import { Prisma } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { keyToPublicUrl } from 'src/storage/object-url';
import type { FeatureRequestCommentType, FeatureRequestItemType } from './feature-request.model';

const authorSelect = { id: true, name: true, avatar: true } satisfies Prisma.UserSelect;

// `votes` is filtered to the current user so we can derive `hasVoted` without loading every vote.
const itemInclude = (userId: string) =>
  ({
    user: { select: authorSelect },
    _count: { select: { votes: true, comments: true } },
    votes: { where: { userId }, select: { id: true } },
  }) satisfies Prisma.FeatureRequestInclude;

const detailInclude = (userId: string) =>
  ({
    ...itemInclude(userId),
    comments: {
      include: { user: { select: authorSelect } },
      orderBy: { createdAt: 'asc' },
    },
  }) satisfies Prisma.FeatureRequestInclude;

type ItemRow = Prisma.FeatureRequestGetPayload<{ include: ReturnType<typeof itemInclude> }>;
type DetailRow = Prisma.FeatureRequestGetPayload<{ include: ReturnType<typeof detailInclude> }>;
type CommentRow = Prisma.FeatureRequestCommentGetPayload<{
  include: { user: { select: typeof authorSelect } };
}>;
type Author = Prisma.UserGetPayload<{ select: typeof authorSelect }>;

const toAuthor = (user: Author) => ({
  id: user.id,
  name: user.name,
  avatar: keyToPublicUrl(user.avatar),
});

const toItem = (row: ItemRow): FeatureRequestItemType => ({
  id: row.id,
  title: row.title,
  description: row.description,
  images: row.images.map((key) => keyToPublicUrl(key)).filter((url): url is string => !!url),
  status: row.status,
  voteCount: row._count.votes,
  commentCount: row._count.comments,
  hasVoted: row.votes.length > 0,
  author: toAuthor(row.user),
  createdAt: row.createdAt,
});

const toComment = (row: CommentRow): FeatureRequestCommentType => ({
  id: row.id,
  content: row.content,
  author: toAuthor(row.user),
  createdAt: row.createdAt,
});

@Injectable()
export class FeatureRequestRepository {
  constructor(private readonly prismaService: PrismaService) {}

  async list(userId: string): Promise<FeatureRequestItemType[]> {
    const rows = await this.prismaService.featureRequest.findMany({
      where: { isPublished: true },
      include: itemInclude(userId),
      orderBy: [{ votes: { _count: 'desc' } }, { createdAt: 'desc' }],
    });
    return rows.map(toItem);
  }

  async getById(id: string, userId: string) {
    const row: DetailRow | null = await this.prismaService.featureRequest.findFirst({
      where: { id, isPublished: true },
      include: detailInclude(userId),
    });
    if (!row) return null;
    return { ...toItem(row), comments: row.comments.map(toComment) };
  }

  async create(
    userId: string,
    data: { title: string; description: string; images?: string[] },
  ): Promise<FeatureRequestItemType> {
    const row = await this.prismaService.featureRequest.create({
      data: {
        userId,
        title: data.title,
        description: data.description,
        images: data.images ?? [],
      },
      include: itemInclude(userId),
    });
    return toItem(row);
  }

  userHistory(userId: string): Promise<{ createdAt: Date }[]> {
    return this.prismaService.featureRequest.findMany({
      where: { userId },
      select: { createdAt: true },
    });
  }

  async exists(id: string): Promise<boolean> {
    const count = await this.prismaService.featureRequest.count({ where: { id, isPublished: true } });
    return count > 0;
  }

  async toggleVote(requestId: string, userId: string): Promise<{ voted: boolean; voteCount: number }> {
    const existing = await this.prismaService.featureRequestVote.findUnique({
      where: { requestId_userId: { requestId, userId } },
    });
    if (existing) {
      await this.prismaService.featureRequestVote.delete({ where: { id: existing.id } });
    } else {
      // Unique [requestId, userId] makes a concurrent double-submit a no-op instead of a second vote.
      await this.prismaService.featureRequestVote.create({ data: { requestId, userId } }).catch((error) => {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
          throw error;
        }
      });
    }
    const voteCount = await this.prismaService.featureRequestVote.count({ where: { requestId } });
    return { voted: !existing, voteCount };
  }

  async addComment(requestId: string, userId: string, content: string): Promise<FeatureRequestCommentType> {
    const row = await this.prismaService.featureRequestComment.create({
      data: { requestId, userId, content },
      include: { user: { select: authorSelect } },
    });
    return toComment(row);
  }
}
