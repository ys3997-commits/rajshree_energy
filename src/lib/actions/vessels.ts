"use server";

import { capitalizeName } from "@/lib/domain/format";
import { memoize } from "@/lib/memoryCache";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireSignedIn, requirePage } from "@/lib/auth/access";

const qualityClassInclude = {
  origin: { select: { id: true, name: true } },
  qualityOption: { select: { id: true, name: true } },
} as const;

export async function listVessels(options?: { activeOnly?: boolean }) {
  await requireSignedIn();
  const activeOnly = options?.activeOnly === true;
  return memoize(`opts:vessels:${activeOnly ? "1" : "0"}`, 30_000, () =>
    prisma.vessel.findMany({
      where: activeOnly ? { active: true } : undefined,
      include: {
        qualityClass: { include: qualityClassInclude },
        port: { select: { id: true, name: true, state: true } },
      },
      orderBy: { vesselName: "asc" },
    }),
  );
}

export type VesselInput = {
  vesselName: string;
  qualityClassId: string;
  portId: string;
  active?: boolean;
};

function validateVesselInput(input: VesselInput) {
  if (!input.vesselName.trim()) throw new Error("Vessel name is required");
  if (!input.qualityClassId) throw new Error("Quality class is required");
  if (!input.portId) throw new Error("Port is required");
}

function vesselRelationData(input: VesselInput) {
  return {
    vesselName: capitalizeName(input.vesselName) ?? input.vesselName.trim(),
    active: input.active ?? true,
    qualityClass: { connect: { id: input.qualityClassId } },
    port: { connect: { id: input.portId } },
  };
}

export async function createVessel(input: VesselInput) {
  await requirePage("options-indirect-expenses");
  validateVesselInput(input);

  const row = await prisma.vessel.create({
    data: vesselRelationData(input),
  });
  revalidatePath("/vessels");
  return { id: row.id };
}

export async function updateVessel(id: string, input: VesselInput) {
  await requirePage("options-indirect-expenses");
  validateVesselInput(input);

  const existing = await prisma.vessel.findUnique({ where: { id } });
  if (!existing) throw new Error("Vessel not found");

  const row = await prisma.vessel.update({
    where: { id },
    data: vesselRelationData(input),
  });
  revalidatePath("/vessels");
  return { id: row.id };
}

export async function updateVesselActive(id: string, active: boolean) {
  await requirePage("options-indirect-expenses");
  const existing = await prisma.vessel.findUnique({ where: { id } });
  if (!existing) throw new Error("Vessel not found");

  await prisma.vessel.update({
    where: { id },
    data: { active },
  });
  revalidatePath("/vessels");
}

export async function deleteVessel(id: string) {
  await requirePage("options-indirect-expenses");
  const [purchaseOrders, dispatches] = await Promise.all([
    prisma.purchaseOrder.count({ where: { vesselId: id } }),
    prisma.dispatch.count({ where: { vesselId: id } }),
  ]);
  if (purchaseOrders + dispatches > 0) {
    throw new Error(
      "Cannot delete: this vessel is used by purchase orders or dispatches",
    );
  }
  await prisma.vessel.delete({ where: { id } });
  revalidatePath("/vessels");
}
