/**
 * Seed SaleExecutiveCommissionRate from existing SaleExecutiveOption.commissionPerMt.
 * effectiveFrom = earliest customer dispatch for that executive, else 1970-01-01.
 *
 * Run: npx tsx prisma/backfill-commission-rates.ts
 */
import { PrismaClient } from "../src/generated/prisma";

const prisma = new PrismaClient();

async function main() {
  const options = await prisma.saleExecutiveOption.findMany({
    select: { id: true, name: true, commissionPerMt: true },
    orderBy: { name: "asc" },
  });

  let created = 0;
  let skipped = 0;

  for (const option of options) {
    const existing = await prisma.saleExecutiveCommissionRate.count({
      where: { saleExecutiveOptionId: option.id },
    });
    if (existing > 0) {
      skipped += 1;
      continue;
    }

    const earliest = await prisma.dispatch.findFirst({
      where: {
        order: {
          customer: {
            saleExecutive: { equals: option.name, mode: "insensitive" },
          },
        },
      },
      orderBy: { dispatchDate: "asc" },
      select: { dispatchDate: true },
    });

    const effectiveFrom = earliest?.dispatchDate
      ? new Date(
          `${earliest.dispatchDate.toISOString().slice(0, 10)}T00:00:00.000Z`,
        )
      : new Date("1970-01-01T00:00:00.000Z");

    await prisma.saleExecutiveCommissionRate.create({
      data: {
        saleExecutiveOptionId: option.id,
        effectiveFrom,
        commissionPerMt: option.commissionPerMt,
      },
    });
    created += 1;
    console.log(
      `  ${option.name}: ${option.commissionPerMt.toFixed()} from ${effectiveFrom.toISOString().slice(0, 10)}`,
    );
  }

  console.log(
    `Backfill done: created ${created}, skipped ${skipped} (already had history)`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
