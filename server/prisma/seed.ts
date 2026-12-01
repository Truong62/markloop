import { PrismaPg } from '@prisma/adapter-pg';
import { hash } from 'bcrypt';
import { config } from 'dotenv';
import { PrismaClient } from '../generated/prisma/client';
import { PLAN_DEFINITIONS } from '../src/shared/constants/plan.constants';
import { ROLE_NAME } from '../src/shared/constants/role.constants';

config({ path: '.env' });

const ADMIN_COUNT = 1;
const ADMIN_PASSWORD = 'Admin@123';

async function main() {
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL,
  });
  const prisma = new PrismaClient({ adapter });

  for (const name of [ROLE_NAME.CLIENT, ROLE_NAME.ADMIN] as const) {
    await prisma.role.upsert({
      where: { name },
      update: {},
      create: { name, description: `${name} role` },
    });
  }

  const adminRole = await prisma.role.findUniqueOrThrow({ where: { name: ROLE_NAME.ADMIN } });
  const adminPasswordHash = await hash(ADMIN_PASSWORD, 10);
  for (let i = 1; i <= ADMIN_COUNT; i++) {
    const email = `admin${i}@markloop.dev`;
    await prisma.user.upsert({
      where: { email },
      update: { roleId: adminRole.id, status: 'ACTIVE' },
      create: {
        email,
        name: `Admin ${i}`,
        password: adminPasswordHash,
        roleId: adminRole.id,
        status: 'ACTIVE',
      },
    });
  }

  for (const def of Object.values(PLAN_DEFINITIONS)) {
    const stripePriceId = def.stripePriceEnv ? (process.env[def.stripePriceEnv] ?? null) : null;
    const data = {
      name: def.name,
      priceMonthly: def.priceMonthly,
      stripePriceId,
      maxProjects: def.maxProjects,
      maxAiFixesMonthly: def.maxAiFixesMonthly,
      maxStorageBytes: def.maxStorageBytes === null ? null : BigInt(def.maxStorageBytes),
      maxApiKeys: def.maxApiKeys,
      maxSeats: def.maxSeats,
      maxConcurrentWatch: def.maxConcurrentWatch,
      versionRetention: def.versionRetention,
      features: def.features as unknown as Record<string, boolean>,
    };
    await prisma.plan.upsert({
      where: { tier: def.tier },
      update: data,
      create: { tier: def.tier, ...data },
    });
  }

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
