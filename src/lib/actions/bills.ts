"use server";

import { BillStatus, type Prisma } from "@/generated/prisma";
import {
  assertCanEditBillAccountVoucher,
  canEditBillAccountVoucher,
} from "@/lib/auth/checklistEditAccess";
import {
  AccessDeniedError,
  requireOwner,
  requireSignedIn, requirePage,
} from "@/lib/auth/access";
import { hasFullPower } from "@/lib/auth/fullPower";
import { toDecimal } from "@/lib/domain/computations";
import {
  BILL_REAPPROVE_WITHIN_CALENDAR_DAYS,
  billDateRange,
  canApproveBill,
  canRejectBill,
  canUploadBill,
  canViewBill,
  parseBillSort,
  parseBillStatusFilter,
  parseBillTextFilter,
  parseIssuedByKeywords,
  parseIsoDay,
  type BillSortDir,
  type BillSortKey,
  validateApproverName,
  validateOwnerReviewRemark,
  validateAccountVoucherNo,
  validateInvoiceAmount,
  validateBillUpload,
  validateInvoiceIssuedBy,
  type BillStatus as BillStatusName,
} from "@/lib/domain/bills";
import { convertBillUploadToPdf } from "@/lib/domain/billToPdf";
import {
  approvalYearFromIsoDay,
  nextApprovalNumber,
  parseApprovalNumber,
} from "@/lib/domain/approvalNumbers";
import { capitalizeName } from "@/lib/domain/format";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";

const BILLS_PAGE_SIZE = 20;

const billSelect = {
  id: true,
  approvalNo: true,
  date: true,
  invoiceIssuedBy: true,
  invoiceAmount: true,
  approverName: true,
  remark: true,
  status: true,
  reviewRemark: true,
  accountVoucherNo: true,
  reviewedAt: true,
  staffId: true,
  createdAt: true,
  staff: { select: { id: true, name: true } },
  files: {
    select: { id: true, fileName: true, fileMime: true, sortOrder: true },
    orderBy: { sortOrder: "asc" as const },
  },
} as const;

export type BillFileRow = {
  id: string;
  fileName: string;
  fileMime: string;
};

export type BillRow = {
  id: string;
  approvalNo: string | null;
  date: string;
  invoiceIssuedBy: string;
  invoiceAmount: string | null;
  approverName: string;
  remark: string;
  files: BillFileRow[];
  status: BillStatusName;
  reviewRemark: string;
  accountVoucherNo: string;
  canEditAccountVoucher: boolean;
  reviewedAt: string | null;
  staffId: string;
  staffName: string;
};

export type BillSenderOption = {
  id: string;
  name: string;
};

export type BillListResult = {
  rows: BillRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  counts: { all: number; pending: number; approved: number; rejected: number };
  senders: BillSenderOption[];
  canUpload: boolean;
  isOwner: boolean;
};

function parseDate(value: string): Date {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new Error("Date is required");
  }
  const date = new Date(`${trimmed}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) throw new Error("Invalid date");
  return date;
}

function toBillRow(
  access: Awaited<ReturnType<typeof requireBillsAccess>>,
  row: {
  id: string;
  approvalNo: string | null;
  date: Date;
  invoiceIssuedBy: string;
  invoiceAmount: { toString(): string } | null;
  approverName: string;
  remark: string;
  status: BillStatus;
  reviewRemark: string;
  accountVoucherNo: string;
  reviewedAt: Date | null;
  staffId: string;
  staff: { name: string };
  files: { id: string; fileName: string; fileMime: string }[];
},
): BillRow {
  return {
    id: row.id,
    approvalNo: row.approvalNo,
    date: row.date.toISOString().slice(0, 10),
    invoiceIssuedBy: row.invoiceIssuedBy,
    invoiceAmount: row.invoiceAmount?.toString() ?? null,
    approverName: row.approverName,
    remark: row.remark,
    files: row.files.map((file) => ({
      id: file.id,
      fileName: file.fileName,
      fileMime: file.fileMime,
    })),
    status: row.status,
    reviewRemark: row.reviewRemark,
    accountVoucherNo: row.accountVoucherNo,
    canEditAccountVoucher: canEditBillAccountVoucher(access, row),
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    staffId: row.staffId,
    staffName: capitalizeName(row.staff.name) ?? row.staff.name,
  };
}

async function requireBillsAccess() {
  const access = await requireSignedIn();
  if (hasFullPower(access)) return access;
  if (!access.pageKeys.includes("bills")) {
    throw new AccessDeniedError();
  }
  return access;
}

function formFile(formData: FormData): File | null {
  const single = formData.get("file");
  if (single instanceof File && (single.size > 0 || single.name.trim() !== "")) {
    return single;
  }
  return null;
}

type BillTx = Pick<typeof prisma, "bill">;

async function ensureBillApprovalNumbers(): Promise<void> {
  const missing = await prisma.bill.findMany({
    where: { approvalNo: null },
    select: { id: true, date: true, createdAt: true },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }, { id: "asc" }],
  });
  if (missing.length === 0) return;

  const existing = await prisma.bill.findMany({
    where: { approvalNo: { not: null } },
    select: { approvalNo: true },
  });
  const byYear = new Map<number, string[]>();
  for (const row of existing) {
    const parsed = parseApprovalNumber(row.approvalNo);
    if (!parsed) continue;
    const list = byYear.get(parsed.year) ?? [];
    list.push(row.approvalNo!);
    byYear.set(parsed.year, list);
  }

  for (const bill of missing) {
    const year = bill.date.getUTCFullYear();
    const numbers = byYear.get(year) ?? [];
    const approvalNo = nextApprovalNumber(numbers, year);
    await prisma.bill.update({
      where: { id: bill.id },
      data: { approvalNo },
    });
    numbers.push(approvalNo);
    byYear.set(year, numbers);
  }
}

async function allocateApprovalNumber(tx: BillTx, year: number): Promise<string> {
  const rows = await tx.bill.findMany({
    where: { approvalNo: { startsWith: `AN ${year}-` } },
    select: { approvalNo: true },
  });
  const approvalNo = nextApprovalNumber(
    rows.map((row) => row.approvalNo),
    year,
  );
  const existing = await tx.bill.findUnique({
    where: { approvalNo },
    select: { id: true },
  });
  if (existing) {
    throw new Error(`Approval number ${approvalNo} is already taken`);
  }
  return approvalNo;
}

/** Suggest the next approval number for the bill date year (AN 2025-0001). */
export async function suggestNextApprovalNumber(dateIso: string): Promise<string> {
  await requireSignedIn();
  await ensureBillApprovalNumbers();
  const year = approvalYearFromIsoDay(dateIso);
  const rows = await prisma.bill.findMany({
    where: { approvalNo: { startsWith: `AN ${year}-` } },
    select: { approvalNo: true },
  });
  return nextApprovalNumber(
    rows.map((row) => row.approvalNo),
    year,
  );
}

function billListOrderBy(
  sort: { sort: BillSortKey; dir: BillSortDir } | null,
): Prisma.BillOrderByWithRelationInput[] {
  const tieBreaker: Prisma.BillOrderByWithRelationInput = { createdAt: "desc" };
  if (!sort) return [{ date: "desc" }, tieBreaker];
  const dir = sort.dir;
  switch (sort.sort) {
    case "approvalNo":
      return [{ approvalNo: { sort: dir, nulls: "last" } }, tieBreaker];
    case "date":
      return [{ date: dir }, tieBreaker];
    case "issuedBy":
      return [{ invoiceIssuedBy: dir }, tieBreaker];
    case "amount":
      return [{ invoiceAmount: { sort: dir, nulls: "last" } }, tieBreaker];
    case "approver":
      return [{ approverName: dir }, tieBreaker];
    case "sentBy":
      return [{ staff: { name: dir } }, tieBreaker];
  }
}

function invoiceIssuedByKeywordWhere(keywords: string[]) {
  if (keywords.length === 0) return {};
  return {
    AND: keywords.map((keyword) => ({
      invoiceIssuedBy: { contains: keyword, mode: "insensitive" as const },
    })),
  };
}

export async function listBills(options?: {
  page?: number;
  status?: string | null;
  dateFrom?: string | null;
  dateTo?: string | null;
  approver?: string | null;
  sentBy?: string | null;
  issuedBy?: string | null;
  sort?: string | null;
  dir?: string | null;
}): Promise<BillListResult> {
  await requirePage("bills");
  const access = await requireBillsAccess();
  await ensureBillApprovalNumbers();
  const pageSize = BILLS_PAGE_SIZE;
  const requestedPage = Math.max(1, Math.floor(options?.page ?? 1));
  const status = parseBillStatusFilter(options?.status);
  const dateFrom = parseIsoDay(options?.dateFrom);
  const dateTo = parseIsoDay(options?.dateTo);
  const approver = parseBillTextFilter(options?.approver);
  const sentBy =
    hasFullPower(access) ? parseBillTextFilter(options?.sentBy) : null;
  const issuedByKeywords = parseIssuedByKeywords(options?.issuedBy);
  const sort = parseBillSort(options?.sort, options?.dir);
  const filterWhere = {
    ...(approver ? { approverName: approver } : {}),
    ...(sentBy ? { staffId: sentBy } : {}),
    ...billDateRange(dateFrom, dateTo),
    ...invoiceIssuedByKeywordWhere(issuedByKeywords),
  };
  const listWhere = { ...filterWhere, ...(status ? { status } : {}) };

  const [all, pending, approved, rejected, total, senders] = await Promise.all([
    prisma.bill.count({ where: filterWhere }),
    prisma.bill.count({ where: { ...filterWhere, status: "PENDING" } }),
    prisma.bill.count({ where: { ...filterWhere, status: "APPROVED" } }),
    prisma.bill.count({ where: { ...filterWhere, status: "REJECTED" } }),
    prisma.bill.count({ where: listWhere }),
    hasFullPower(access)
      ? prisma.staff.findMany({
          where: { bills: { some: {} } },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        })
      : Promise.resolve([]),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const skip = (page - 1) * pageSize;

  const rows = await prisma.bill.findMany({
    where: listWhere,
    select: billSelect,
    orderBy: billListOrderBy(sort),
    skip,
    take: pageSize,
  });

  return {
    rows: rows.map((row) => toBillRow(access, row)),
    total,
    page,
    pageSize,
    totalPages,
    counts: { all, pending, approved, rejected },
    senders,
    canUpload: canUploadBill(access),
    isOwner: hasFullPower(access),
  };
}

export async function createBill(formData: FormData): Promise<BillRow> {
  await requirePage("bills");
  const access = await requireBillsAccess();
  if (!canUploadBill(access) || access.kind !== "staff") {
    throw new AccessDeniedError("Only staff can upload bills");
  }

  const date = parseDate(String(formData.get("date") ?? ""));
  const invoiceIssuedBy =
    capitalizeName(validateInvoiceIssuedBy(String(formData.get("invoiceIssuedBy") ?? ""))) ??
    "";
  const invoiceAmount = toDecimal(
    validateInvoiceAmount(String(formData.get("invoiceAmount") ?? "")),
  );
  const approverName = validateApproverName(
    String(formData.get("approverName") ?? ""),
  );
  const ownerMatch = await prisma.ownerOption.findFirst({
    where: { name: approverName },
    select: { id: true },
  });
  if (!ownerMatch) {
    throw new Error("Approver name must be from RE Leadership");
  }
  const remark = validateOwnerReviewRemark(
    String(formData.get("remark") ?? ""),
    "Doer remark",
  );
  const uploaded = formFile(formData);
  if (!uploaded) throw new Error("Document is required");
  const meta = validateBillUpload({ name: uploaded.name, size: uploaded.size });
  const pdf = await convertBillUploadToPdf({
    fileName: meta.fileName,
    bytes: new Uint8Array(await uploaded.arrayBuffer()),
  });

  await ensureBillApprovalNumbers();

  const row = await prisma.$transaction(async (tx) => {
    const year = date.getUTCFullYear();
    const approvalNo = await allocateApprovalNumber(tx, year);
    return tx.bill.create({
      data: {
        approvalNo,
        date,
        invoiceIssuedBy,
        invoiceAmount,
        approverName,
        remark,
        staffId: access.id,
        files: {
          create: {
            fileName: pdf.fileName,
            fileMime: pdf.mime,
            fileData: pdf.bytes,
            sortOrder: 0,
          },
        },
      },
      select: billSelect,
    });
  });

  revalidatePath("/bills");
  return toBillRow(access, row);
}

export async function reviewBill(
  id: string,
  status: "APPROVED" | "REJECTED",
  remark: string,
): Promise<BillRow> {
  const access = await requireOwner();
  const reviewRemark = validateOwnerReviewRemark(
    remark,
    status === "APPROVED" ? "Approval remark" : "Rejection remark",
    { optional: status === "APPROVED" },
  );

  const existing = await prisma.bill.findUnique({
    where: { id },
    select: { id: true, status: true, reviewedAt: true },
  });
  if (!existing) throw new Error("Bill not found");
  const allowed =
    status === "APPROVED"
      ? canApproveBill(access, existing.status, {
          reviewedAt: existing.reviewedAt,
        })
      : canRejectBill(access, existing.status);
  if (!allowed) {
    throw new Error(
      status === "APPROVED" && existing.status === "REJECTED"
        ? `Rejected bills can only be re-approved within ${BILL_REAPPROVE_WITHIN_CALENDAR_DAYS} days of rejection`
        : "This bill cannot be reviewed in its current state",
    );
  }

  const row = await prisma.bill.update({
    where: { id },
    data: {
      status,
      reviewRemark,
      reviewedAt: new Date(),
    },
    select: billSelect,
  });

  revalidatePath("/bills");
  return toBillRow(access, row);
}

export async function updateBillAccountVoucherNo(
  id: string,
  accountVoucherNo: string,
): Promise<BillRow> {
  await requirePage("bills");
  const access = await requireBillsAccess();
  const existing = await prisma.bill.findUnique({
    where: { id },
    select: {
      accountVoucherNo: true,
    },
  });
  if (!existing) throw new Error("Bill not found");
  if (!canViewBill(access)) {
    throw new AccessDeniedError();
  }
  assertCanEditBillAccountVoucher(access, existing);

  const row = await prisma.bill.update({
    where: { id },
    data: {
      accountVoucherNo: validateAccountVoucherNo(accountVoucherNo),
    },
    select: billSelect,
  });

  revalidatePath("/bills");
  return toBillRow(access, row);
}

export async function getBillFile(id: string): Promise<{
  fileName: string;
  fileMime: string;
  fileData: Uint8Array;
}> {
  await requirePage("bills");
  const access = await requireBillsAccess();
  const row = await prisma.billFile.findUnique({
    where: { id },
    select: {
      fileName: true,
      fileMime: true,
      fileData: true,
    },
  });
  if (row) {
    if (!canViewBill(access)) {
      throw new AccessDeniedError();
    }
    return {
      fileName: row.fileName,
      fileMime: row.fileMime,
      fileData: row.fileData,
    };
  }

  const bill = await prisma.bill.findUnique({
    where: { id },
    select: {
      files: {
        select: { fileName: true, fileMime: true, fileData: true },
        orderBy: { sortOrder: "asc" },
        take: 1,
      },
    },
  });
  const first = bill?.files[0];
  if (!bill || !first || !canViewBill(access)) {
    throw new AccessDeniedError();
  }
  return {
    fileName: first.fileName,
    fileMime: first.fileMime,
    fileData: first.fileData,
  };
}
