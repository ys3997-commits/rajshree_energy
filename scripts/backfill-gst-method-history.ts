import { PrismaClient } from "../src/generated/prisma";

const prisma = new PrismaClient();

async function main() {
  const missing = await prisma.transporter.findMany({
    where: { gstMethodHistory: { none: {} } },
    select: { id: true, gstMethod: true, createdAt: true },
  });

  let n = 0;
  for (const transporter of missing) {
    const day = transporter.createdAt.toISOString().slice(0, 10);
    await prisma.transporterGstMethodHistory.create({
      data: {
        transporterId: transporter.id,
        gstMethod: transporter.gstMethod,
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
