import { hasEditPassForAny } from "@/lib/auth/editPass";
import { hasFullPower } from "@/lib/auth/fullPower";
import { AccessDeniedError } from "@/lib/auth/errors";
import type { Access } from "@/lib/auth/types";
import { isBillAccountVoucherComplete } from "@/lib/domain/bills";
import {
  canStaffEditChecklist,
  isPurchaseChecklistComplete,
  isReconciliationComplete,
  isSaleChecklistComplete,
  isTransportChecklistComplete,
} from "@/lib/domain/dispatchChecklist";
import type { DispatchTerms } from "@/generated/prisma";
import type { DecimalLike } from "@/lib/domain/computations";

export function canEditBillAccountVoucher(
  access: Exclude<Access, { kind: "none" }>,
  row: {
    accountVoucherNo: string;
  },
): boolean {
  if (hasFullPower(access)) return true;
  if (hasEditPassForAny(access, ["bills"])) return true;
  return !isBillAccountVoucherComplete(row);
}

export function assertCanEditBillAccountVoucher(
  access: Exclude<Access, { kind: "none" }>,
  row: {
    accountVoucherNo: string;
  },
): void {
  if (canEditBillAccountVoucher(access, row)) return;
  throw new AccessDeniedError(
    "Account voucher can no longer be edited after it has been completed.",
  );
}

export function canEditPurchaseChecklist(
  access: Exclude<Access, { kind: "none" }>,
  row: {
    purchaseInvoiceNumber: string | null;
    entryInTally: boolean;
    purchaseChecklistCompletedAt: Date | null;
  },
): boolean {
  if (hasFullPower(access)) return true;
  if (hasEditPassForAny(access, ["update-purchase"])) return true;
  return canStaffEditChecklist({
    isComplete: isPurchaseChecklistComplete(row),
    completedAt: row.purchaseChecklistCompletedAt,
  });
}

export function canEditReconciliationChecklist(
  access: Exclude<Access, { kind: "none" }>,
  row: {
    reconciled: boolean;
    reconciliationCompletedAt: Date | null;
  },
): boolean {
  if (hasFullPower(access)) return true;
  if (hasEditPassForAny(access, ["dispatches-reconciliation"])) return true;
  return canStaffEditChecklist({
    isComplete: isReconciliationComplete(row),
    completedAt: row.reconciliationCompletedAt,
  });
}

export function canEditSaleChecklist(
  access: Exclude<Access, { kind: "none" }>,
  row: {
    saleInvoiceNumber: string | null;
    receivingQuantity: DecimalLike | null;
    dispatchTerms: DispatchTerms;
    saleChecklistCompletedAt: Date | null;
  },
): boolean {
  if (hasFullPower(access)) return true;
  if (hasEditPassForAny(access, ["update-sale"])) return true;
  return canStaffEditChecklist({
    isComplete: isSaleChecklistComplete(row),
    completedAt: row.saleChecklistCompletedAt,
  });
}

export function canEditTransportChecklist(
  access: Exclude<Access, { kind: "none" }>,
  row: {
    biltyHardCopy: boolean;
    transportInvoiceNo: string | null;
    invoiceHardCopy: boolean;
    transportEntryInTally: boolean;
    transportChecklistCompletedAt: Date | null;
  },
): boolean {
  if (hasFullPower(access)) return true;
  if (hasEditPassForAny(access, ["update-transport", "reports-transport-engine"])) {
    return true;
  }
  return canStaffEditChecklist({
    isComplete: isTransportChecklistComplete(row),
    completedAt: row.transportChecklistCompletedAt,
  });
}

export function assertCanEditPurchaseChecklist(
  access: Exclude<Access, { kind: "none" }>,
  row: {
    purchaseInvoiceNumber: string | null;
    entryInTally: boolean;
    purchaseChecklistCompletedAt: Date | null;
  },
): void {
  if (canEditPurchaseChecklist(access, row)) return;
  throw new AccessDeniedError(
    "Purchase checklist can no longer be edited after the day it was completed.",
  );
}

export function assertCanEditReconciliationChecklist(
  access: Exclude<Access, { kind: "none" }>,
  row: {
    reconciled: boolean;
    reconciliationCompletedAt: Date | null;
  },
): void {
  if (canEditReconciliationChecklist(access, row)) return;
  throw new AccessDeniedError(
    "Reconciliation can no longer be edited after the day it was completed.",
  );
}

export function assertCanEditSaleChecklist(
  access: Exclude<Access, { kind: "none" }>,
  row: {
    saleInvoiceNumber: string | null;
    receivingQuantity: DecimalLike | null;
    dispatchTerms: DispatchTerms;
    saleChecklistCompletedAt: Date | null;
  },
): void {
  if (canEditSaleChecklist(access, row)) return;
  throw new AccessDeniedError(
    "Sale checklist can no longer be edited after the day it was completed.",
  );
}

export function assertCanEditTransportChecklist(
  access: Exclude<Access, { kind: "none" }>,
  row: {
    biltyHardCopy: boolean;
    transportInvoiceNo: string | null;
    invoiceHardCopy: boolean;
    transportEntryInTally: boolean;
    transportChecklistCompletedAt: Date | null;
  },
): void {
  if (canEditTransportChecklist(access, row)) return;
  throw new AccessDeniedError(
    "Transport checklist can no longer be edited after the day it was completed.",
  );
}
