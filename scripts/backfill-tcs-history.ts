import { PrismaClient } from "../src/generated/prisma";

const prisma = new PrismaClient();

async function main() {
  const missing = await prisma.customer.findMany({
    where: { tcsBasisHistory: { none: {} } },
    select: { id: true, tcsCalculationBasis: true, createdAt: true },
  });

  let n = 0;
  for (const customer of missing) {
    const day = customer.createdAt.toISOString().slice(0, 10);
    await prisma.customerTcsBasisHistory.create({
      data: {
        customerId: customer.id,
        basis: customer.tcsCalculationBasis,
        effectiveFrom: new Date(`${day}T00:00:00.000Z`),
      },
    });
    n += 1;
  }

  console.log(`backfilled ${n}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
