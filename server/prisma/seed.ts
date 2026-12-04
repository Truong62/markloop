import { PrismaPg } from '@prisma/adapter-pg';
import { hash } from 'bcrypt';
import { config } from 'dotenv';
import { PrismaClient, UserStatus } from '../generated/prisma/client';
import { PLAN_DEFINITIONS } from '../src/shared/constants/plan.constants';
import { ROLE_NAME } from '../src/shared/constants/role.constants';

config({ path: '.env' });

const ADMIN_EMAIL = 'admin1@markloop.dev';
const ADMIN_NAME = 'Admin 1';
const ADMIN_PASSWORD = 'Admin@123';
const BCRYPT_SALT_ROUNDS = 10;

async function seedRoles(prisma: PrismaClient) {
  for (const name of [ROLE_NAME.CLIENT, ROLE_NAME.ADMIN] as const) {
    await prisma.role.upsert({
      where: { name },
      update: {},
      create: { name, description: `${name} role` },
    });
  }
}

async function seedAdmin(prisma: PrismaClient) {
  const adminRole = await prisma.role.findUniqueOrThrow({ where: { name: ROLE_NAME.ADMIN } });
  const adminPasswordHash = await hash(ADMIN_PASSWORD, BCRYPT_SALT_ROUNDS);
  await prisma.user.upsert({
    where: { email: ADMIN_EMAIL },
    update: { roleId: adminRole.id, status: UserStatus.ACTIVE },
    create: {
      email: ADMIN_EMAIL,
      name: ADMIN_NAME,
      password: adminPasswordHash,
      roleId: adminRole.id,
      status: UserStatus.ACTIVE,
    },
  });
}

async function seedPlans(prisma: PrismaClient) {
  for (const definition of Object.values(PLAN_DEFINITIONS)) {
    const stripePriceId = definition.stripePriceEnv ? (process.env[definition.stripePriceEnv] ?? null) : null;
    const data = {
      name: definition.name,
      priceMonthly: definition.priceMonthly,
      stripePriceId,
      maxProjects: definition.maxProjects,
      maxAiFixesMonthly: definition.maxAiFixesMonthly,
      maxStorageBytes: definition.maxStorageBytes === null ? null : BigInt(definition.maxStorageBytes),
      maxApiKeys: definition.maxApiKeys,
      maxSeats: definition.maxSeats,
      maxConcurrentWatch: definition.maxConcurrentWatch,
      versionRetention: definition.versionRetention,
      features: { ...definition.features },
    };
    await prisma.plan.upsert({
      where: { tier: definition.tier },
      update: data,
      create: { tier: definition.tier, ...data },
    });
  }
}

async function main() {
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL,
  });
  const prisma = new PrismaClient({ adapter });

  try {
    await seedRoles(prisma);
    await seedAdmin(prisma);
    await seedPlans(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
