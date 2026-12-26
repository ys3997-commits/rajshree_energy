"use server";

import type { DocumentGroup } from "@/app/(dashboard)/documents/documentEntities";
import { listDocumentGroups } from "@/lib/actions/option-lists";
import { requireOwner } from "@/lib/auth/access";
import {
  editPassStatus,
  labelForPageKey,
  pagesOpenToStaff,
  parseIstDateTimeLocal,
  type EditPassStatus,
} from "@/lib/auth/editPass";
import { isAdminRole } from "@/lib/auth/fullPower";
import { staffCanOpenPageKey } from "@/lib/auth/pages";
import { forgetMemoPrefix } from "@/lib/memoryCache";
import { prisma } from "@/lib/prisma";

export type EditPassRow = {
  id: string;
  staffId: string;
  staffName: string;
  pageKey: string;
  pageLabel: string;
  startsAt: string;
  endsAt: string;
  note: string;
  status: EditPassStatus;
};

async function loadRows(): Promise<EditPassRow[]> {
  const [rows, documentGroups] = await Promise.all([
    prisma.editPass.findMany({
      include: { staff: { select: { id: true, name: true, pageKeys: true } } },
      orderBy: { startsAt: "desc" },
    }),
    listDocumentGroups(),
  ]);
  const now = new Date();
  const mapped = rows.map((row) => {
    const pageOpen = staffCanOpenPageKey(row.staff.pageKeys, row.pageKey);
    return {
      id: row.id,
      staffId: row.staffId,
      staffName: row.staff.name,
      pageKey: row.pageKey,
      pageLabel: labelForPageKey(row.pageKey, documentGroups),
      startsAt: row.startsAt.toISOString(),
      endsAt: row.endsAt.toISOString(),
      note: row.note,
      status: editPassStatus(
        {
          startsAt: row.startsAt,
          endsAt: row.endsAt,
          revokedAt: row.revokedAt,
          pageOpen,
        },
        now,
      ),
    } satisfies EditPassRow;
  });
  const rank: Record<EditPassStatus, number> = {
    active: 0,
    scheduled: 1,
    "no-access": 2,
    ended: 3,
    cancelled: 4,
  };
  return mapped.sort((a, b) => {
    const byStatus = rank[a.status] - rank[b.status];
    if (byStatus !== 0) return byStatus;
    return a.startsAt < b.startsAt ? 1 : -1;
  });
}

export async function listEditPasses(): Promise<EditPassRow[]> {
  await requireOwner();
  return loadRows();
}

export async function createEditPass(input: {
  staffId: string;
  pageKey: string;
  startsAt: string;
  endsAt: string;
  note?: string;
}): Promise<EditPassRow[]> {
  await requireOwner();
  const staffId = input.staffId.trim();
  const pageKey = input.pageKey.trim();
  if (!staffId) throw new Error("Select a team member");
  if (!pageKey) throw new Error("Select a page");

  const startsAt = parseIstDateTimeLocal(input.startsAt);
  const endsAt = parseIstDateTimeLocal(input.endsAt);
  if (!startsAt || !endsAt) throw new Error("Enter a start and end time");
  if (endsAt <= startsAt) throw new Error("End time must be after the start time");
  if (endsAt <= new Date()) throw new Error("End time must be in the future");

  const note = (input.note ?? "").trim();
  if (note.length > 200) throw new Error("Note must be 200 characters or less");

  const staff = await prisma.staff.findUnique({
    where: { id: staffId },
    select: { id: true, role: true, passwordHash: true, pageKeys: true },
  });
  if (!staff) throw new Error("Team member not found");
  if (isAdminRole(staff.role)) {
    throw new Error("Admins can already edit every page");
  }
  if (!staff.passwordHash) throw new Error("This person cannot sign in");

  const documentGroups: DocumentGroup[] = await listDocumentGroups();
  const openPages = pagesOpenToStaff(staff.pageKeys, documentGroups);
  if (!openPages.some((page) => page.key === pageKey)) {
    throw new Error(
      "Edit permission can be given only for a page this person can already open",
    );
  }

  await prisma.editPass.create({
    data: { staffId, pageKey, startsAt, endsAt, note },
  });
  forgetMemoPrefix("staff-passes:");
  return loadRows();
}

export async function revokeEditPass(id: string): Promise<EditPassRow[]> {
  await requireOwner();
  const passId = id.trim();
  if (!passId) throw new Error("Edit pass not found");
  const existing = await prisma.editPass.findUnique({
    where: { id: passId },
    select: { id: true, revokedAt: true },
  });
  if (!existing) throw new Error("Edit pass not found");
  if (!existing.revokedAt) {
    await prisma.editPass.update({
      where: { id: passId },
      data: { revokedAt: new Date() },
    });
  }
  forgetMemoPrefix("staff-passes:");
  return loadRows();
}
