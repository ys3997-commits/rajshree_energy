"use server";

import {
  CorrectionStatus,
  CorrectionTransactionType,
  Prisma,
} from "@/generated/prisma";
import {
  AccessDeniedError,
  requireSignedIn,
} from "@/lib/auth/access";
import { hasEditPass } from "@/lib/auth/editPass";
import { hasFullPower } from "@/lib/auth/fullPower";
import { staffHasPageKey } from "@/lib/auth/pages";
import {
  CORRECTION_TRANSACTION_TYPE_LABEL,
  correctionStatusDisplayLabel,
  canMarkCorrectionCorrected,
  parseCorrectionStatus,
  parseCorrectionTransactionType,
  validateCorrectionMessage,
  type CorrectionStatus as CorrectionStatusName,
  type CorrectionTransactionType as CorrectionTransactionTypeName,
} from "@/lib/domain/corrections";
import { displayDispatchNumber } from "@/lib/domain/dispatchNumbers";
import { capitalizeName, formatDateDdMmYyyy } from "@/lib/domain/format";
import {
  parsePurchaseOrderSequence,
  parseSaleOrderSequence,
} from "@/lib/domain/orderNumbers";
import { forgetMemoPrefix } from "@/lib/memoryCache";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";

function displayOrderDigits(
  poNumber: string,
  kind: "sale" | "purchase",
): string {
  const seq =
    kind === "sale"
      ? parseSaleOrderSequence(poNumber)
      : parsePurchaseOrderSequence(poNumber);
  if (seq != null) return String(seq).padStart(4, "0");
  return poNumber.replace(/^(SO|PO)\s+/i, "").trim() || poNumber;
}

function revalidateCorrections() {
  forgetMemoPrefix("nav:pending-corrections");
  revalidatePath("/corrections");
  revalidatePath("/", "layout");
}

function assertCorrectionsAccess(
  access: Awaited<ReturnType<typeof requireSignedIn>>,
) {
  if (canAccessCorrections(access)) return;
  throw new AccessDeniedError("No access to Correction");
}

export type CorrectionSerialOption = {
  id: string;
  label: string;
};

export type CorrectionTeamMemberOption = {
  id: string;
  name: string;
};

export type CorrectionSerialOptionsByType = Record<
  CorrectionTransactionTypeName,
  CorrectionSerialOption[]
>;

function canAccessCorrections(
  access: Awaited<ReturnType<typeof requireSignedIn>>,
): boolean {
  if (hasFullPower(access)) return true;
  if (access.pageKeys === "all") return true;
  return staffHasPageKey(access.pageKeys, "corrections");
}

/** Pending correction count for the nav badge. Returns 0 without access. */
export async function countPendingCorrections(): Promise<number> {
  const access = await requireSignedIn();
  if (!canAccessCorrections(access)) return 0;

  return prisma.dispatchCorrection.count({
    where: { status: CorrectionStatus.PENDING },
  });
}

export type CorrectionRow = {
  id: string;
  transactionType: CorrectionTransactionTypeName;
  transactionTypeLabel: string;
  /** Id of the linked purchase order, sale order, or dispatch. */
  serialId: string;
  serialNumber: string;
  /** Same pattern as the Serial no dropdown: `0001 · 24/11/2026`. */
  serialLabel: string;
  message: string;
  status: CorrectionStatusName;
  statusLabel: string;
  createdByName: string;
  taggedStaffId: string | null;
  taggedToName: string;
  createdAt: string;
  resolvedAt: string | null;
};

function correctionSerialLabel(
  serialNumber: string,
  date: Date | null | undefined,
): string {
  if (!date) return serialNumber;
  const formatted = formatDateDdMmYyyy(
    new Date(date).toISOString().slice(0, 10),
  );
  return `${serialNumber} · ${formatted}`;
}

function dateOrCreatedAt(
  orderDate: Date | null | undefined,
  createdAt: Date,
): Date {
  return orderDate ?? createdAt;
}

export async function listCorrectionTeamMembers(): Promise<
  CorrectionTeamMemberOption[]
> {
  const access = await requireSignedIn();
  assertCorrectionsAccess(access);

  const rows = await prisma.staff.findMany({
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  return rows.flatMap((row) => {
    const name = capitalizeName(row.name) ?? row.name.trim();
    if (!name) return [];
    return [{ id: row.id, name }];
  });
}

export async function listCorrectionSerialOptions(): Promise<CorrectionSerialOptionsByType> {
  const access = await requireSignedIn();
  assertCorrectionsAccess(access);

  const [purchaseOrders, saleOrders, dispatches] = await Promise.all([
    prisma.purchaseOrder.findMany({
      select: {
        id: true,
        poNumber: true,
        orderDate: true,
        createdAt: true,
      },
      orderBy: [{ orderDate: "desc" }, { createdAt: "desc" }],
      take: 2000,
    }),
    prisma.order.findMany({
      select: {
        id: true,
        poNumber: true,
        orderDate: true,
        createdAt: true,
      },
      orderBy: [{ orderDate: "desc" }, { createdAt: "desc" }],
      take: 2000,
    }),
    prisma.dispatch.findMany({
      where: { dispatchNumber: { not: null } },
      select: {
        id: true,
        dispatchNumber: true,
        dispatchDate: true,
      },
      orderBy: [{ dispatchDate: "desc" }, { createdAt: "desc" }],
      take: 2000,
    }),
  ]);

  return {
    PURCHASE_ORDER: purchaseOrders.map((row) => {
      const serialNumber = displayOrderDigits(row.poNumber, "purchase");
      return {
        id: row.id,
        label: correctionSerialLabel(
          serialNumber,
          dateOrCreatedAt(row.orderDate, row.createdAt),
        ),
      };
    }),
    SALE_ORDER: saleOrders.map((row) => {
      const serialNumber = displayOrderDigits(row.poNumber, "sale");
      return {
        id: row.id,
        label: correctionSerialLabel(
          serialNumber,
          dateOrCreatedAt(row.orderDate, row.createdAt),
        ),
      };
    }),
    DISPATCH: dispatches
      .filter((row) => row.dispatchNumber)
      .map((row) => {
        const serialNumber = displayDispatchNumber(row.dispatchNumber);
        return {
          id: row.id,
          label: correctionSerialLabel(serialNumber, row.dispatchDate),
        };
      }),
  };
}

type CorrectionRecord = {
  id: string;
  transactionType: CorrectionTransactionType;
  dispatchId: string | null;
  orderId: string | null;
  purchaseOrderId: string | null;
  message: string;
  status: CorrectionStatus;
  createdAt: Date;
  resolvedAt: Date | null;
  dispatch: {
    dispatchNumber: string | null;
    dispatchDate: Date;
  } | null;
  order: {
    poNumber: string;
    orderDate: Date | null;
    createdAt: Date;
  } | null;
  purchaseOrder: {
    poNumber: string;
    orderDate: Date | null;
    createdAt: Date;
  } | null;
  taggedStaffId: string | null;
  createdByStaff: { name: string } | null;
  taggedStaff: { name: string } | null;
};

function mapCorrectionRow(row: CorrectionRecord): CorrectionRow {
  const transactionType = row.transactionType as CorrectionTransactionTypeName;
  let serialId = "";
  let serialNumber = "—";
  let serialLabel = "—";

  if (transactionType === "DISPATCH" && row.dispatch) {
    serialId = row.dispatchId ?? "";
    serialNumber = displayDispatchNumber(row.dispatch.dispatchNumber);
    serialLabel = correctionSerialLabel(
      serialNumber,
      row.dispatch.dispatchDate,
    );
  } else if (transactionType === "SALE_ORDER" && row.order) {
    serialId = row.orderId ?? "";
    serialNumber = displayOrderDigits(row.order.poNumber, "sale");
    serialLabel = correctionSerialLabel(
      serialNumber,
      dateOrCreatedAt(row.order.orderDate, row.order.createdAt),
    );
  } else if (transactionType === "PURCHASE_ORDER" && row.purchaseOrder) {
    serialId = row.purchaseOrderId ?? "";
    serialNumber = displayOrderDigits(row.purchaseOrder.poNumber, "purchase");
    serialLabel = correctionSerialLabel(
      serialNumber,
      dateOrCreatedAt(
        row.purchaseOrder.orderDate,
        row.purchaseOrder.createdAt,
      ),
    );
  }

  return {
    id: row.id,
    transactionType,
    transactionTypeLabel: CORRECTION_TRANSACTION_TYPE_LABEL[transactionType],
    serialId,
    serialNumber,
    serialLabel,
    message: row.message,
    status: row.status,
    statusLabel: correctionStatusDisplayLabel(
      row.status,
      row.resolvedAt?.toISOString() ?? null,
    ),
    createdByName: row.createdByStaff?.name?.trim()
      ? (capitalizeName(row.createdByStaff.name) ?? row.createdByStaff.name)
      : "Owner",
    taggedStaffId: row.taggedStaffId,
    taggedToName: row.taggedStaff?.name?.trim()
      ? (capitalizeName(row.taggedStaff.name) ?? row.taggedStaff.name)
      : "—",
    createdAt: row.createdAt.toISOString(),
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
  };
}

const correctionInclude = {
  dispatch: { select: { dispatchNumber: true, dispatchDate: true } },
  order: { select: { poNumber: true, orderDate: true, createdAt: true } },
  purchaseOrder: {
    select: { poNumber: true, orderDate: true, createdAt: true },
  },
  createdByStaff: { select: { name: true } },
  taggedStaff: { select: { name: true } },
} as const;

export async function listCorrections(filters: {
  status?: string;
} = {}): Promise<CorrectionRow[]> {
  const access = await requireSignedIn();
  assertCorrectionsAccess(access);

  const where: Prisma.DispatchCorrectionWhereInput = {};
  const status = parseCorrectionStatus(filters.status);
  if (status) where.status = status;

  const rows = await prisma.dispatchCorrection.findMany({
    where,
    include: correctionInclude,
    orderBy: [{ createdAt: "desc" }],
    take: 500,
  });

  return sortCorrectionRows(rows.map(mapCorrectionRow));
}

function sortCorrectionRows(rows: CorrectionRow[]): CorrectionRow[] {
  return [...rows].sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === "PENDING" ? -1 : 1;
    }
    return b.createdAt.localeCompare(a.createdAt);
  });
}

async function assertCorrectionTargetExists(input: {
  transactionType: CorrectionTransactionTypeName;
  serialId: string;
}): Promise<string> {
  const serialId = input.serialId.trim();
  if (!serialId) throw new Error("Select a serial number");

  if (input.transactionType === "DISPATCH") {
    const dispatch = await prisma.dispatch.findUnique({
      where: { id: serialId },
      select: { id: true },
    });
    if (!dispatch) throw new Error("Dispatch not found");
    return serialId;
  }

  if (input.transactionType === "SALE_ORDER") {
    const order = await prisma.order.findUnique({
      where: { id: serialId },
      select: { id: true },
    });
    if (!order) throw new Error("Sale order not found");
    return serialId;
  }

  const purchaseOrder = await prisma.purchaseOrder.findUnique({
    where: { id: serialId },
    select: { id: true },
  });
  if (!purchaseOrder) throw new Error("Purchase order not found");
  return serialId;
}

async function resolveTaggedStaffId(
  raw: string | null | undefined,
): Promise<string> {
  const id = raw?.trim() ?? "";
  if (!id) throw new Error("Select a team member");
  const staff = await prisma.staff.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!staff) throw new Error("Team member not found");
  return staff.id;
}

function targetLinkFields(input: {
  transactionType: CorrectionTransactionTypeName;
  serialId: string;
}): {
  transactionType: CorrectionTransactionType;
  dispatchId: string | null;
  orderId: string | null;
  purchaseOrderId: string | null;
} {
  if (input.transactionType === "DISPATCH") {
    return {
      transactionType: CorrectionTransactionType.DISPATCH,
      dispatchId: input.serialId,
      orderId: null,
      purchaseOrderId: null,
    };
  }
  if (input.transactionType === "SALE_ORDER") {
    return {
      transactionType: CorrectionTransactionType.SALE_ORDER,
      dispatchId: null,
      orderId: input.serialId,
      purchaseOrderId: null,
    };
  }
  return {
    transactionType: CorrectionTransactionType.PURCHASE_ORDER,
    dispatchId: null,
    orderId: null,
    purchaseOrderId: input.serialId,
  };
}

export async function createCorrection(input: {
  transactionType: string;
  serialId: string;
  message: string;
  taggedStaffId: string;
}): Promise<CorrectionRow> {
  const access = await requireSignedIn();
  assertCorrectionsAccess(access);

  const transactionType = parseCorrectionTransactionType(input.transactionType);
  if (!transactionType) throw new Error("Select a transaction type");
  const message = validateCorrectionMessage(input.message);
  const serialId = await assertCorrectionTargetExists({
    transactionType,
    serialId: input.serialId,
  });
  const taggedStaffId = await resolveTaggedStaffId(input.taggedStaffId);

  const staffId = access.kind === "staff" ? access.id : null;

  const created = await prisma.dispatchCorrection.create({
    data: {
      ...targetLinkFields({ transactionType, serialId }),
      message,
      status: CorrectionStatus.PENDING,
      createdByStaffId: staffId,
      taggedStaffId,
    },
    include: correctionInclude,
  });

  revalidateCorrections();
  return mapCorrectionRow(created);
}

export async function updateCorrection(input: {
  id: string;
  transactionType: string;
  serialId: string;
  message: string;
  taggedStaffId: string;
}): Promise<CorrectionRow> {
  const access = await requireSignedIn();
  assertCorrectionsAccess(access);

  const id = input.id.trim();
  if (!id) throw new Error("Correction not found");
  const transactionType = parseCorrectionTransactionType(input.transactionType);
  if (!transactionType) throw new Error("Select a transaction type");
  const message = validateCorrectionMessage(input.message);

  const existing = await prisma.dispatchCorrection.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) throw new Error("Correction not found");

  const serialId = await assertCorrectionTargetExists({
    transactionType,
    serialId: input.serialId,
  });
  const taggedStaffId = await resolveTaggedStaffId(input.taggedStaffId);

  const updated = await prisma.dispatchCorrection.update({
    where: { id },
    data: {
      ...targetLinkFields({ transactionType, serialId }),
      message,
      taggedStaffId,
    },
    include: correctionInclude,
  });

  revalidateCorrections();
  return mapCorrectionRow(updated);
}

export async function deleteCorrection(input: {
  id: string;
}): Promise<void> {
  const access = await requireSignedIn();
  assertCorrectionsAccess(access);

  const id = input.id.trim();
  if (!id) throw new Error("Correction not found");

  const existing = await prisma.dispatchCorrection.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) throw new Error("Correction not found");

  await prisma.dispatchCorrection.delete({ where: { id } });
  revalidateCorrections();
}

export async function updateCorrectionStatus(input: {
  id: string;
  status: string;
}): Promise<CorrectionRow> {
  const access = await requireSignedIn();
  assertCorrectionsAccess(access);

  const id = input.id.trim();
  if (!id) throw new Error("Correction not found");
  const status = parseCorrectionStatus(input.status);
  if (!status) throw new Error("Invalid status");

  const existing = await prisma.dispatchCorrection.findUnique({
    where: { id },
    select: { id: true, taggedStaffId: true },
  });
  if (!existing) throw new Error("Correction not found");
  if (
    !canMarkCorrectionCorrected({
      isAdminOrOwner: hasFullPower(access),
      allowAny: hasEditPass(access, "corrections"),
      staffId: access.kind === "staff" ? access.id : null,
      taggedStaffId: existing.taggedStaffId,
    })
  ) {
    throw new Error(
      "Only an admin, the owner, or the tagged team member can correct this",
    );
  }

  const updated = await prisma.dispatchCorrection.update({
    where: { id },
    data: {
      status,
      resolvedAt: status === CorrectionStatus.DONE ? new Date() : null,
    },
    include: correctionInclude,
  });

  revalidateCorrections();
  return mapCorrectionRow(updated);
}
