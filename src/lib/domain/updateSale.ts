import { DispatchTerms } from "@/generated/prisma";

function isBlankReceived(value: unknown): boolean {
  if (value == null) return true;
  if (value === "") return true;
  const text = String(value).trim();
  return text === "" || text === "—";
}

/** True when FOR dispatch has no unloaded / factory receiving quantity yet. */
export function isUpdateSaleMissingUnloadedQty(row: {
  receivingQuantity: unknown;
  dispatchTerms: DispatchTerms | string | null | undefined;
}): boolean {
  if (row.dispatchTerms === DispatchTerms.EX_PORT) return false;
  return isBlankReceived(row.receivingQuantity);
}
