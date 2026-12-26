"use server";

import {
  documentGroupsFromEntities,
  isDocumentKind,
  slugFromDocumentName,
  type DocumentEntity,
  type DocumentGroup,
  type DocumentKind,
} from "@/app/(dashboard)/documents/documentEntities";
import { Prisma } from "@/generated/prisma";
import { capitalizeName } from "@/lib/domain/format";
import { INDIAN_STATES_AND_UTS } from "@/lib/domain/indianStates";
import { forgetMemo, memoize } from "@/lib/memoryCache";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireSignedIn, requireOwner, requirePage, requireEditPower } from "@/lib/auth/access";

const OPTION_PATHS = [
  "/options",
  "/payments",
  "/payments/taxes",
  "/payments/book-expenses",
  "/customers",
  "/transporters",
  "/bills",
  "/documents",
] as const;

function revalidateOptionPaths() {
  forgetMemo("opts:cities");
  forgetMemo("opts:states");
  forgetMemo("opts:sectors");
  forgetMemo("opts:dealing-companies");
  forgetMemo("opts:documents");
  forgetMemo("opts:sale-executives");
  for (const path of OPTION_PATHS) {
    revalidatePath(path);
  }
}

function trimName(name: string, label: string) {
  const trimmed = capitalizeName(name);
  if (!trimmed) throw new Error(`${label} is required`);
  return trimmed;
}

export async function listSaleExecutiveOptions() {
  await requireSignedIn();
  return memoize("opts:sale-executives", 60_000, () =>
    prisma.saleExecutiveOption.findMany({ orderBy: { name: "asc" } }),
  );
}

export async function createSaleExecutiveOption(name: string) {
  await requireEditPower("options-sale-executives");
  const row = await prisma.saleExecutiveOption.create({
    data: { name: trimName(name, "Name") },
  });
  revalidateOptionPaths();
  return { id: row.id };
}

export async function updateSaleExecutiveOption(id: string, name: string) {
  await requireEditPower("options-sale-executives");
  const row = await prisma.saleExecutiveOption.update({
    where: { id },
    data: { name: trimName(name, "Name") },
  });
  revalidateOptionPaths();
  return { id: row.id };
}

export async function deleteSaleExecutiveOption(id: string) {
  await requireOwner();
  await prisma.saleExecutiveOption.delete({ where: { id } });
  revalidateOptionPaths();
}

function trimState(state: string, label = "State") {
  const trimmed = state.trim();
  if (!trimmed) throw new Error(`${label} is required`);
  if (!INDIAN_STATES_AND_UTS.includes(trimmed as (typeof INDIAN_STATES_AND_UTS)[number])) {
    throw new Error("Select a valid Indian state or union territory");
  }
  return trimmed;
}

export async function listCityOptions() {
  await requireSignedIn();
  return memoize("opts:cities", 60_000, () =>
    prisma.cityOption.findMany({ orderBy: { name: "asc" } }),
  );
}

export async function createCityOption(name: string, state: string) {
  await requireEditPower("options-cities");
  const row = await prisma.cityOption.create({
    data: {
      name: trimName(name, "Name"),
      state: trimState(state),
    },
  });
  revalidateOptionPaths();
  return { id: row.id };
}

export async function updateCityOption(id: string, name: string, state: string) {
  await requireEditPower("options-cities");
  const row = await prisma.cityOption.update({
    where: { id },
    data: {
      name: trimName(name, "Name"),
      state: trimState(state),
    },
  });
  revalidateOptionPaths();
  return { id: row.id };
}

export async function deleteCityOption(id: string) {
  await requireOwner();
  await prisma.cityOption.delete({ where: { id } });
  revalidateOptionPaths();
}

export async function listStateOptions() {
  await requireSignedIn();
  return memoize("opts:states", 60_000, () =>
    prisma.stateOption.findMany({ orderBy: { name: "asc" } }),
  );
}

export async function createStateOption(name: string) {
  await requireEditPower("options-cities");
  const row = await prisma.stateOption.create({
    data: { name: trimName(name, "Name") },
  });
  revalidateOptionPaths();
  return { id: row.id };
}

export async function updateStateOption(id: string, name: string) {
  await requireEditPower("options-cities");
  const row = await prisma.stateOption.update({
    where: { id },
    data: { name: trimName(name, "Name") },
  });
  revalidateOptionPaths();
  return { id: row.id };
}

export async function deleteStateOption(id: string) {
  await requireOwner();
  await prisma.stateOption.delete({ where: { id } });
  revalidateOptionPaths();
}

export async function listSectorOptions() {
  await requireSignedIn();
  return memoize("opts:sectors", 60_000, () =>
    prisma.sectorOption.findMany({ orderBy: { name: "asc" } }),
  );
}

export async function createSectorOption(name: string) {
  await requireEditPower("options-sectors");
  const row = await prisma.sectorOption.create({
    data: { name: trimName(name, "Name") },
  });
  revalidateOptionPaths();
  return { id: row.id };
}

export async function updateSectorOption(id: string, name: string) {
  await requireEditPower("options-sectors");
  const row = await prisma.sectorOption.update({
    where: { id },
    data: { name: trimName(name, "Name") },
  });
  revalidateOptionPaths();
  return { id: row.id };
}

export async function deleteSectorOption(id: string) {
  await requireOwner();
  await prisma.sectorOption.delete({ where: { id } });
  revalidateOptionPaths();
}

export async function listDealingCompanyOptions() {
  await requireSignedIn();
  return memoize("opts:dealing-companies", 60_000, () =>
    prisma.dealingCompanyOption.findMany({ orderBy: { name: "asc" } }),
  );
}

export async function createDealingCompanyOption(name: string) {
  await requireEditPower("options-dealing-companies");
  const row = await prisma.dealingCompanyOption.create({
    data: { name: trimName(name, "Name") },
  });
  revalidateOptionPaths();
  return { id: row.id };
}

export async function updateDealingCompanyOption(id: string, name: string) {
  await requireEditPower("options-dealing-companies");
  const row = await prisma.dealingCompanyOption.update({
    where: { id },
    data: { name: trimName(name, "Name") },
  });
  revalidateOptionPaths();
  return { id: row.id };
}

export async function deleteDealingCompanyOption(id: string) {
  await requireOwner();
  await prisma.dealingCompanyOption.delete({ where: { id } });
  revalidateOptionPaths();
}

export async function listIndirectExpenseOptions() {
  await requireSignedIn();
  return memoize("opts:indirect-expenses", 60_000, () =>
    prisma.indirectExpenseOption.findMany({ orderBy: { name: "asc" } }),
  );
}

export async function createIndirectExpenseOption(name: string) {
  await requireEditPower("options-indirect-expenses");
  const row = await prisma.indirectExpenseOption.create({
    data: { name: trimName(name, "Name") },
  });
  revalidateOptionPaths();
  return { id: row.id };
}

export async function updateIndirectExpenseOption(id: string, name: string) {
  await requireEditPower("options-indirect-expenses");
  const row = await prisma.indirectExpenseOption.update({
    where: { id },
    data: { name: trimName(name, "Name") },
  });
  revalidateOptionPaths();
  return { id: row.id };
}

export async function deleteIndirectExpenseOption(id: string) {
  await requireOwner();
  await prisma.indirectExpenseOption.delete({ where: { id } });
  revalidateOptionPaths();
}

export async function listGovernmentTaxOptions() {
  await requireSignedIn();
  return memoize("opts:government-taxes", 60_000, () =>
    prisma.governmentTaxOption.findMany({ orderBy: { name: "asc" } }),
  );
}

export async function createGovernmentTaxOption(name: string) {
  await requireEditPower("options-government-taxes");
  const row = await prisma.governmentTaxOption.create({
    data: { name: trimName(name, "Name") },
  });
  revalidateOptionPaths();
  return { id: row.id };
}

export async function updateGovernmentTaxOption(id: string, name: string) {
  await requireEditPower("options-government-taxes");
  const row = await prisma.governmentTaxOption.update({
    where: { id },
    data: { name: trimName(name, "Name") },
  });
  revalidateOptionPaths();
  return { id: row.id };
}

export async function deleteGovernmentTaxOption(id: string) {
  await requireOwner();
  await prisma.governmentTaxOption.delete({ where: { id } });
  revalidateOptionPaths();
}

function asDocumentUniqueError(error: unknown): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    throw new Error("A document with this name already exists");
  }
  throw error;
}

function trimDocumentKind(kind: string): DocumentKind {
  if (!isDocumentKind(kind)) {
    throw new Error("Select Company or Individual");
  }
  return kind;
}

async function uniqueDocumentSlug(base: string): Promise<string> {
  let slug = base;
  let n = 2;
  while (await prisma.documentOption.findUnique({ where: { slug } })) {
    slug = `${base}-${n}`;
    n += 1;
  }
  return slug;
}

export async function listDocumentOptions() {
  await requireSignedIn();
  return memoize("opts:documents", 60_000, () =>
    prisma.documentOption.findMany({
      orderBy: [{ kind: "asc" }, { name: "asc" }],
    }),
  );
}

export async function listDocumentGroups(): Promise<DocumentGroup[]> {
  await requireSignedIn();
  const rows = await listDocumentOptions();
  const entities: DocumentEntity[] = rows.map((row) => ({
    slug: row.slug,
    label: row.name,
    kind: trimDocumentKind(row.kind),
  }));
  return documentGroupsFromEntities(entities);
}

function revalidateDocumentPaths() {
  forgetMemo("nav:document-groups");
  revalidateOptionPaths();
  revalidatePath("/", "layout");
}

export async function createDocumentOption(name: string, kind: string) {
  await requirePage("documents");
  const trimmed = trimName(name, "Name");
  const documentKind = trimDocumentKind(kind);
  const slug = await uniqueDocumentSlug(slugFromDocumentName(trimmed));
  try {
    const row = await prisma.documentOption.create({
      data: { name: trimmed, slug, kind: documentKind },
    });
    revalidateDocumentPaths();
    return { id: row.id };
  } catch (error) {
    asDocumentUniqueError(error);
  }
}

export async function updateDocumentOption(
  id: string,
  name: string,
  kind: string,
) {
  await requirePage("documents");
  const trimmed = trimName(name, "Name");
  const documentKind = trimDocumentKind(kind);
  try {
    const row = await prisma.documentOption.update({
      where: { id },
      data: { name: trimmed, kind: documentKind },
    });
    revalidateDocumentPaths();
    return { id: row.id };
  } catch (error) {
    asDocumentUniqueError(error);
  }
}

export async function deleteDocumentOption(id: string) {
  await requirePage("documents");
  const used = await prisma.memberDocument.count({ where: { memberId: id } });
  if (used > 0) {
    throw new Error("Cannot delete: this member has uploaded documents");
  }
  await prisma.documentOption.delete({ where: { id } });
  revalidateDocumentPaths();
}

export type DocumentEntryRow = {
  id: string;
  name: string;
  kind: DocumentKind;
};

export async function listDocumentEntries(): Promise<DocumentEntryRow[]> {
  await requireSignedIn();
  const rows = await prisma.documentEntry.findMany({
    orderBy: [{ name: "asc" }],
  });
  return rows.flatMap((row) =>
    isDocumentKind(row.kind)
      ? [{ id: row.id, name: row.name, kind: row.kind }]
      : [],
  );
}

export async function createDocumentEntry(name: string, kind: string) {
  await requirePage("documents");
  const trimmed = trimName(name, "Document name");
  const documentKind = trimDocumentKind(kind);
  try {
    const row = await prisma.documentEntry.create({
      data: { name: trimmed, kind: documentKind },
    });
    revalidateDocumentPaths();
    return { id: row.id };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new Error("This document already exists");
    }
    throw error;
  }
}

export async function updateDocumentEntry(
  id: string,
  name: string,
  kind: string,
) {
  await requirePage("documents");
  const trimmed = trimName(name, "Document name");
  const documentKind = trimDocumentKind(kind);
  try {
    const row = await prisma.documentEntry.update({
      where: { id },
      data: { name: trimmed, kind: documentKind },
    });
    revalidateDocumentPaths();
    return { id: row.id };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new Error("This document already exists");
    }
    throw error;
  }
}

export async function deleteDocumentEntry(id: string) {
  await requirePage("documents");
  const used = await prisma.memberDocument.count({
    where: { documentEntryId: id },
  });
  if (used > 0) {
    throw new Error("Cannot delete: this document has uploads");
  }
  await prisma.documentEntry.delete({ where: { id } });
  revalidateDocumentPaths();
}

function revalidateLeadershipPaths() {
  revalidatePath("/options");
  revalidatePath("/bills");
  revalidatePath("/");
}

export async function listOwnerOptions() {
  await requireSignedIn();
  return prisma.ownerOption.findMany({ orderBy: { name: "asc" } });
}

export async function createOwnerOption(name: string) {
  await requireOwner();
  const row = await prisma.ownerOption.create({
    data: { name: trimName(name, "Name") },
  });
  revalidateLeadershipPaths();
  return { id: row.id };
}

export async function updateOwnerOption(id: string, name: string) {
  await requireOwner();
  const row = await prisma.ownerOption.update({
    where: { id },
    data: { name: trimName(name, "Name") },
  });
  revalidateLeadershipPaths();
  return { id: row.id };
}

export async function deleteOwnerOption(id: string) {
  await requireOwner();
  await prisma.ownerOption.delete({ where: { id } });
  revalidateLeadershipPaths();
}
