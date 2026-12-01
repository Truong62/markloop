import { Injectable } from '@nestjs/common';
import type { Prisma } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';

// actorId + request origin, threaded from the controller so every admin mutation is attributable.
export type AdminActor = { id: string; ip?: string; userAgent?: string };

@Injectable()
export class AuditService {
  constructor(private readonly prismaService: PrismaService) {}

  // ip/userAgent are folded into metadata (AdminAuditLog has no dedicated columns) so every admin
  // mutation carries its origin without a schema change.
  log(
    actor: AdminActor,
    action: string,
    targetType: string,
    targetId: string,
    metadata?: Record<string, unknown>,
  ) {
    const merged =
      actor.ip || actor.userAgent
        ? { ...metadata, _ip: actor.ip ?? null, _userAgent: actor.userAgent ?? null }
        : metadata;
    return this.prismaService.adminAuditLog.create({
      data: {
        actorId: actor.id,
        action,
        targetType,
        targetId,
        metadata: (merged ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
  }
}
