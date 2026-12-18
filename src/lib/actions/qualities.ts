"use server";

import { revalidatePath } from "next/cache";
import { capitalizeName, formatQualityClass } from "@/lib/domain/format";
import { memoize } from "@/lib/memoryCache";
import { prisma } from "@/lib/prisma";
import { AccessDeniedError, requireSignedIn, requirePage } from "@/lib/auth/access";
import { hasEditPassForAny } from "@/lib/auth/editPass";
import { hasFullPower } from "@/lib/auth/fullPower";
import { staffHasPageKey } from "@/lib/auth/pages";

const qualityClassInclude = {
  origin: { select: { id: true, name: true } },
  qualityOption: { select: { id: true, name: true } },
} as const;

async function requireQualitiesEdit(passKeys: string[]) {
  const access = await requireSignedIn();
  if (hasFullPower(access)) return access;
  if (access.kind === "staff" && staffHasPageKey(access.pageKeys, "qualities")) {
    return access;
  }
  if (hasEditPassForAny(access, passKeys)) return access;
  throw new AccessDeniedError("You do not have edit permission for this page");
}

function normalizeOptionName(name: string, label: string) {
  const trimmed = capitalizeName(name);
  if (!trimmed) throw new Error(`${label} is required`);
  return trimmed;
}

export async function listOriginOptions() {
  await requireSignedIn();
  return prisma.originOption.findMany({ orderBy: { name: "asc" } });
}

export async function listQualityOptions() {
  await requireSignedIn();
  return prisma.qualityOption.findMany({ orderBy: { name: "asc" } });
}

export async function listQualityClasses() {
  await requireSignedIn();
  return memoize("opts:quality-classes", 30_000, async () => {
    const rows = await prisma.qualityClass.findMany({
      include: qualityClassInclude,
    });
    return rows.sort((a, b) =>
      formatQualityClass(a).localeCompare(formatQualityClass(b)),
    );
  });
}

export async function createOriginOption(name: string) {
  await requireQualitiesEdit(["options-origins", "qualities"]);
  const trimmed = normalizeOptionName(name, "Origin name");
  const row = await prisma.originOption.create({ data: { name: trimmed } });
  revalidatePath("/qualities");
  revalidatePath("/options");
  return { id: row.id };
}

export async function updateOriginOption(id: string, name: string) {
  await requireQualitiesEdit(["options-origins", "qualities"]);
  const trimmed = normalizeOptionName(name, "Origin name");
  const row = await prisma.originOption.update({
    where: { id },
    data: { name: trimmed },
  });
  revalidatePath("/qualities");
  revalidatePath("/options");
  revalidatePath("/vessels");
  revalidatePath("/orders");
  revalidatePath("/purchase-orders");
  return { id: row.id };
}

export async function deleteOriginOption(id: string) {
  await requirePage("qualities");
  const used = await prisma.qualityClass.count({ where: { originId: id } });
  if (used > 0) {
    throw new Error(
      "Cannot delete: this origin is used by one or more quality classes",
    );
  }
  await prisma.originOption.delete({ where: { id } });
  revalidatePath("/qualities");
  revalidatePath("/options");
}

export async function createQualityOption(name: string) {
  await requireQualitiesEdit(["options-qualities", "qualities"]);
  const trimmed = normalizeOptionName(name, "Quality name");
  const row = await prisma.qualityOption.create({ data: { name: trimmed } });
  revalidatePath("/qualities");
  revalidatePath("/options");
  return { id: row.id };
}

export async function updateQualityOption(id: string, name: string) {
  await requireQualitiesEdit(["options-qualities", "qualities"]);
  const trimmed = normalizeOptionName(name, "Quality name");
  const row = await prisma.qualityOption.update({
    where: { id },
    data: { name: trimmed },
  });
  revalidatePath("/qualities");
  revalidatePath("/options");
  revalidatePath("/vessels");
  revalidatePath("/orders");
  revalidatePath("/purchase-orders");
  return { id: row.id };
}

export async function deleteQualityOption(id: string) {
  await requirePage("qualities");
  const used = await prisma.qualityClass.count({
    where: { qualityOptionId: id },
  });
  if (used > 0) {
    throw new Error(
      "Cannot delete: this quality is used by one or more quality classes",
    );
  }
  await prisma.qualityOption.delete({ where: { id } });
  revalidatePath("/qualities");
  revalidatePath("/options");
}

export type QualityClassInput = {
  originId: string;
  domestic: boolean;
  qualityOptionId: string;
};

export async function createQualityClass(input: QualityClassInput) {
  await requirePage("qualities");
  if (!input.originId) throw new Error("Origin is required");
  if (!input.qualityOptionId) throw new Error("Quality is required");

  const row = await prisma.qualityClass.create({
    data: {
      originId: input.originId,
      domestic: input.domestic,
      qualityOptionId: input.qualityOptionId,
    },
  });
  revalidatePath("/qualities");
  revalidatePath("/options");
  revalidatePath("/vessels");
  revalidatePath("/orders");
  revalidatePath("/purchase-orders");
  return { id: row.id };
}

export async function updateQualityClass(id: string, input: QualityClassInput) {
  await requirePage("qualities");
  if (!input.originId) throw new Error("Origin is required");
  if (!input.qualityOptionId) throw new Error("Quality is required");

  const row = await prisma.qualityClass.update({
    where: { id },
    data: {
      originId: input.originId,
      domestic: input.domestic,
      qualityOptionId: input.qualityOptionId,
    },
  });
  revalidatePath("/qualities");
  revalidatePath("/options");
  revalidatePath("/vessels");
  revalidatePath("/orders");
  revalidatePath("/purchase-orders");
  return { id: row.id };
}

export async function deleteQualityClass(id: string) {
  await requirePage("qualities");
  const [vessels, orders, purchases] = await Promise.all([
    prisma.vessel.count({ where: { qualityClassId: id } }),
    prisma.order.count({ where: { qualityClassId: id } }),
    prisma.purchaseOrder.count({ where: { qualityClassId: id } }),
  ]);
  if (vessels + orders + purchases > 0) {
    throw new Error(
      "Cannot delete: this quality class is used by vessels or orders",
    );
  }
  await prisma.qualityClass.delete({ where: { id } });
  revalidatePath("/qualities");
  revalidatePath("/options");
}
