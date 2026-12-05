"use server";

import { Decimal } from "@prisma/client/runtime/library";
import { GstMethod } from "@/generated/prisma";
import {
  collectionChangeDate,
  isoDateOnly,
} from "@/lib/domain/collectionFollowUps";
import { capitalizeName } from "@/lib/domain/format";
import { toDecimal } from "@/lib/domain/computations";
import {
  normalizeGstMethod,
  type GstMethodCode,
} from "@/lib/domain/transportGst";
import { forgetMemo, memoize } from "@/lib/memoryCache";
import { revalidatePath } from "next/cache";
import { prisma, type PrismaTx } from "@/lib/prisma";
import { requireSignedIn, requirePage } from "@/lib/auth/access";

export type TransporterGstMethodHistoryRow = {
  id: string;
  gstMethod: GstMethodCode;
  effectiveFrom: string;
};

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
  gstMethod: GstMethodCode;
  gstMethodHistory: TransporterGstMethodHistoryRow[];
};

function parseIsoDay(day: string): Date {
  const trimmed = day.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new Error("Enter a valid From date");
  }
  return new Date(`${trimmed}T00:00:00.000Z`);
}

function mapGstMethodHistory(
  rows: Array<{ id: string; gstMethod: string; effectiveFrom: Date }>,
): TransporterGstMethodHistoryRow[] {
  return rows
    .map((row) => ({
      id: row.id,
      gstMethod: normalizeGstMethod(row.gstMethod),
      effectiveFrom: isoDateOnly(row.effectiveFrom) ?? "",
    }))
    .filter((row) => row.effectiveFrom !== "")
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
}

async function syncTransporterGstMethodCache(
  tx: PrismaTx,
  transporterId: string,
) {
  const latest = await tx.transporterGstMethodHistory.findFirst({
    where: { transporterId },
    orderBy: { effectiveFrom: "desc" },
    select: { gstMethod: true },
  });
  if (!latest) return;
  await tx.transporter.update({
    where: { id: transporterId },
    data: { gstMethod: latest.gstMethod },
    select: { id: true },
  });
}

async function recordGstMethodPeriod(
  tx: PrismaTx,
  transporterId: string,
  gstMethod: GstMethodCode,
  effectiveFrom = collectionChangeDate(),
) {
  const fromDate = parseIsoDay(effectiveFrom);
  await tx.transporterGstMethodHistory.upsert({
    where: {
      transporterId_effectiveFrom: {
        transporterId,
        effectiveFrom: fromDate,
      },
    },
    create: {
      transporterId,
      gstMethod,
      effectiveFrom: fromDate,
    },
    update: { gstMethod },
  });
  await syncTransporterGstMethodCache(tx, transporterId);
}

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
        gstMethod: true,
        gstMethodHistory: {
          orderBy: { effectiveFrom: "desc" },
          select: { id: true, gstMethod: true, effectiveFrom: true },
        },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      ownerName: row.ownerName,
      ownerContactNumber1: row.ownerContactNumber1,
      ownerContactNumber2: row.ownerContactNumber2,
      email: row.email,
      city: row.city,
      state: row.state,
      openingDue: row.openingDue.toString(),
      gstMethod: normalizeGstMethod(row.gstMethod),
      gstMethodHistory: mapGstMethodHistory(row.gstMethodHistory),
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
      gstMethodHistory: {
        orderBy: { effectiveFrom: "desc" },
        select: { id: true, gstMethod: true, effectiveFrom: true },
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
  /** RCM (default) or FCM. */
  gstMethod?: GstMethodCode | null;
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

function parseGstMethod(value: GstMethodCode | null | undefined): GstMethod {
  return normalizeGstMethod(value) === "FCM" ? GstMethod.FCM : GstMethod.RCM;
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
    gstMethod: parseGstMethod(input.gstMethod),
  };
}

function revalidateTransporterPages(id?: string) {
  forgetMemo("opts:transporters");
  revalidatePath("/transporters");
  if (id) revalidatePath(`/transporters/${id}`);
  revalidatePath("/reports/transport");
  revalidatePath("/reports/transport/due");
  revalidatePath("/reports/transport/ledger");
  revalidatePath("/reports/transport-engine");
}

export async function createTransporter(input: TransporterInput) {
  await requirePage("transporters");
  const data = toTransporterData(input);
  const fromDay = collectionChangeDate();
  await prisma.transporter.create({
    data: {
      ...data,
      gstMethodHistory: {
        create: {
          gstMethod: data.gstMethod,
          effectiveFrom: parseIsoDay(fromDay),
        },
      },
    },
    select: { id: true },
  });
  revalidateTransporterPages();
}

export async function updateTransporter(id: string, input: TransporterInput) {
  await requirePage("transporters");
  const data = toTransporterData(input);
  await prisma.$transaction(async (tx) => {
    const existing = await tx.transporter.findUniqueOrThrow({
      where: { id },
      select: {
        gstMethod: true,
        createdAt: true,
        _count: { select: { gstMethodHistory: true } },
      },
    });
    await tx.transporter.update({
      where: { id },
      data,
      select: { id: true },
    });
    if (existing._count.gstMethodHistory === 0) {
      await recordGstMethodPeriod(
        tx,
        id,
        normalizeGstMethod(data.gstMethod),
        isoDateOnly(existing.createdAt) ?? collectionChangeDate(),
      );
    } else if (data.gstMethod !== existing.gstMethod) {
      await recordGstMethodPeriod(
        tx,
        id,
        normalizeGstMethod(data.gstMethod),
      );
    }
  });
  revalidateTransporterPages(id);
}

export async function updateTransporterGstMethodHistory(
  historyId: string,
  input: {
    gstMethod: GstMethodCode;
    effectiveFrom: string;
  },
) {
  await requirePage("transporters");
  const gstMethod = parseGstMethod(input.gstMethod);
  const fromDate = parseIsoDay(input.effectiveFrom);

  await prisma.$transaction(async (tx) => {
    const existing = await tx.transporterGstMethodHistory.findUnique({
      where: { id: historyId },
      select: { id: true, transporterId: true, effectiveFrom: true },
    });
    if (!existing) throw new Error("GST Method history not found");

    const nextDay = isoDateOnly(fromDate) ?? "";
    const currentDay = isoDateOnly(existing.effectiveFrom) ?? "";
    if (nextDay !== currentDay) {
      const clash = await tx.transporterGstMethodHistory.findFirst({
        where: {
          transporterId: existing.transporterId,
          effectiveFrom: fromDate,
          id: { not: historyId },
        },
        select: { id: true },
      });
      if (clash) {
        throw new Error("Another GST Method change already starts on that date");
      }
    }

    await tx.transporterGstMethodHistory.update({
      where: { id: historyId },
      data: { gstMethod, effectiveFrom: fromDate },
      select: { id: true },
    });
    await syncTransporterGstMethodCache(tx, existing.transporterId);
  });

  revalidateTransporterPages();
}

export async function deleteTransporterGstMethodHistory(historyId: string) {
  await requirePage("transporters");

  await prisma.$transaction(async (tx) => {
    const existing = await tx.transporterGstMethodHistory.findUnique({
      where: { id: historyId },
      select: { id: true, transporterId: true },
    });
    if (!existing) throw new Error("GST Method history not found");

    const count = await tx.transporterGstMethodHistory.count({
      where: { transporterId: existing.transporterId },
    });
    if (count <= 1) {
      throw new Error("Keep at least one GST Method history entry");
    }

    await tx.transporterGstMethodHistory.delete({
      where: { id: historyId },
      select: { id: true },
    });
    await syncTransporterGstMethodCache(tx, existing.transporterId);
  });

  revalidateTransporterPages();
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
  revalidateTransporterPages(id);
}
