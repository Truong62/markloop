import { Injectable } from '@nestjs/common';
import { Prisma } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';

export interface ThrottleHitCount {
  hits: number;
  expiresAt: Date;
}

@Injectable()
export class ThrottleHitRepository {
  constructor(private readonly prismaService: PrismaService) {}

  async incrementHit(key: string, now: Date, windowExpiresAt: Date): Promise<ThrottleHitCount> {
    const [throttleHit] = await this.prismaService.$queryRaw<ThrottleHitCount[]>(Prisma.sql`
      INSERT INTO "throttle_hits" ("key", "hits", "expiresAt")
      VALUES (${key}, 1, ${windowExpiresAt})
      ON CONFLICT ("key") DO UPDATE SET
        "hits" = CASE WHEN "throttle_hits"."expiresAt" <= ${now} THEN 1 ELSE "throttle_hits"."hits" + 1 END,
        "expiresAt" = CASE
          WHEN "throttle_hits"."expiresAt" <= ${now} THEN EXCLUDED."expiresAt"
          ELSE "throttle_hits"."expiresAt"
        END
      RETURNING "hits", "expiresAt"
    `);
    return throttleHit;
  }
}
