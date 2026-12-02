"use server";

import { Decimal } from "@prisma/client/runtime/library";
import { capitalizeName } from "@/lib/domain/format";
import { toDecimal } from "@/lib/domain/computations";
import { memoize } from "@/lib/memoryCache";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireSignedIn, requirePage } from "@/lib/auth/access";

export type TransporterListRow = {
  id: string;
  name: string;
  ownerName: string | null;
  ownerContactNumber1: string | null;
  ownerContactNumber2: string | null;
  email: string | null;
  city: string | null;
  state: string | null;
  openingDue: string;
};

export async function listTransporters(): Promise<TransporterListRow[]> {
  await requireSignedIn();
  return memoize("opts:transporters", 30_000, async () => {
    const rows = await prisma.transporter.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        ownerName: true,
        ownerContactNumber1: true,
        ownerContactNumber2: true,
        email: true,
        city: true,
        state: true,
        openingDue: true,
      },
    });
    return rows.map((row) => ({
      ...row,
      openingDue: row.openingDue.toString(),
    }));
  });
}

export async function getTransporter(id: string) {
  await requireSignedIn();
  return prisma.transporter.findUnique({
    where: { id },
    include: {
      dispatches: {
        include: {
          order: {
            select: {
              id: true,
              poNumber: true,
              customer: { select: { name: true } },
              port: { select: { name: true } },
            },
          },
          purchaseOrder: {
            select: {
              id: true,
              poNumber: true,
              importer: { select: { name: true } },
              vessel: { select: { vesselName: true } },
            },
          },
          vessel: { select: { port: { select: { name: true } } } },
        },
        orderBy: [{ dispatchDate: "desc" }, { createdAt: "desc" }],
      },
      payments: {
        select: { direction: true, amount: true },
      },
    },
  });
}

export type TransporterInput = {
  name: string;
  ownerName?: string | null;
  ownerContactNumber1?: string | null;
  ownerContactNumber2?: string | null;
  email?: string | null;
  city?: string | null;
  state?: string | null;
  /** Carry-forward balance; treated as on 01/08/2026. */
  openingDue?: string | number | null;
};

function normalizePhone(value: string | null | undefined): string | null {
  if (!value) return null;
  const digits = value.replace(/\D/g, "");
  return digits || null;
}

function parseOpeningDue(value: string | number | null | undefined): Decimal {
  if (value === undefined || value === null || value === "") {
    return new Decimal(0);
  }
  const d = toDecimal(value);
  if (!d.isFinite()) {
    throw new Error("Opening due must be a valid amount");
  }
  return d.toDecimalPlaces(2);
}

function toTransporterData(input: TransporterInput) {
  return {
    name: capitalizeName(input.name) ?? input.name.trim(),
    ownerName: capitalizeName(input.ownerName),
    ownerContactNumber1: normalizePhone(input.ownerContactNumber1),
    ownerContactNumber2: normalizePhone(input.ownerContactNumber2),
    email: input.email || null,
    city: input.city || null,
    state: input.state || null,
    openingDue: parseOpeningDue(input.openingDue),
  };
}

export async function createTransporter(input: TransporterInput) {
  await requirePage("transporters");
  await prisma.transporter.create({
    data: toTransporterData(input),
    select: { id: true },
  });
  revalidatePath("/transporters");
  revalidatePath("/reports/transport/due");
  revalidatePath("/reports/transport/ledger");
}

export async function updateTransporter(id: string, input: TransporterInput) {
  await requirePage("transporters");
  await prisma.transporter.update({
    where: { id },
    data: toTransporterData(input),
    select: { id: true },
  });
  revalidatePath("/transporters");
  revalidatePath(`/transporters/${id}`);
  revalidatePath("/reports/transport/due");
  revalidatePath("/reports/transport/ledger");
}

export async function deleteTransporter(id: string) {
  await requirePage("transporters");
  const [dispatchCount, paymentCount, discountCount] = await Promise.all([
    prisma.dispatch.count({ where: { transporterId: id } }),
    prisma.payment.count({ where: { transporterId: id } }),
    prisma.discount.count({ where: { transporterId: id } }),
  ]);
  if (dispatchCount > 0) {
    throw new Error(
      "Cannot delete: this transporter is used by one or more dispatches",
    );
  }
  if (paymentCount > 0 || discountCount > 0) {
    throw new Error(
      "Cannot delete: this transporter has payment or discount records",
    );
  }
  await prisma.transporter.delete({ where: { id } });
  revalidatePath("/transporters");
  revalidatePath("/reports/transport/due");
  revalidatePath("/reports/transport/ledger");
}
