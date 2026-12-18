export type CorrectionStatus = "PENDING" | "DONE";

export type CorrectionTransactionType =
  | "PURCHASE_ORDER"
  | "SALE_ORDER"
  | "DISPATCH";

export const CORRECTION_STATUS_LABEL: Record<CorrectionStatus, string> = {
  PENDING: "Pending",
  DONE: "Done",
};

/** Pending stays "Pending"; Done shows "Corrected on DD/MM/YYYY" from the update date. */
export function correctionStatusDisplayLabel(
  status: CorrectionStatus,
  resolvedAtIso: string | null | undefined,
): string {
  if (status === "PENDING") return CORRECTION_STATUS_LABEL.PENDING;
  const datePart = resolvedAtIso?.trim().slice(0, 10) ?? "";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);
  if (!match) return "Corrected on —";
  const [, year, month, day] = match;
  return `Corrected on ${day}/${month}/${year}`;
}

export const CORRECTION_TRANSACTION_TYPE_LABEL: Record<
  CorrectionTransactionType,
  string
> = {
  PURCHASE_ORDER: "Purchase Order",
  SALE_ORDER: "Sale Order",
  DISPATCH: "Dispatch",
};

export const CORRECTION_TRANSACTION_TYPES: CorrectionTransactionType[] = [
  "PURCHASE_ORDER",
  "SALE_ORDER",
  "DISPATCH",
];

export const MAX_CORRECTION_MESSAGE_CHARS = 2000;

export function validateCorrectionMessage(raw: string): string {
  const message = raw.trim().replace(/\s+/g, " ");
  if (!message) {
    throw new Error("Correction message is required");
  }
  if (message.length > MAX_CORRECTION_MESSAGE_CHARS) {
    throw new Error(
      `Correction message must be at most ${MAX_CORRECTION_MESSAGE_CHARS} characters`,
    );
  }
  return message;
}

export function parseCorrectionStatus(
  value: string | null | undefined,
): CorrectionStatus | null {
  if (value === "PENDING" || value === "DONE") return value;
  return null;
}

/** Admin and owner can correct any row. A team member can correct only a row tagged to them. */
export function canMarkCorrectionCorrected(input: {
  isAdminOrOwner: boolean;
  allowAny?: boolean;
  staffId: string | null;
  taggedStaffId: string | null;
}): boolean {
  if (input.isAdminOrOwner || input.allowAny) return true;
  return (
    input.staffId != null &&
    input.taggedStaffId != null &&
    input.staffId === input.taggedStaffId
  );
}

export function parseCorrectionTransactionType(
  value: string | null | undefined,
): CorrectionTransactionType | null {
  if (
    value === "PURCHASE_ORDER" ||
    value === "SALE_ORDER" ||
    value === "DISPATCH"
  ) {
    return value;
  }
  return null;
}
