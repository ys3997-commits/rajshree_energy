import { listBills, suggestNextApprovalNumber } from "@/lib/actions/bills";
import { listOwnerOptions } from "@/lib/actions/option-lists";
import { parseBillSort } from "@/lib/domain/bills";
import { BillsClient } from "./BillsClient";

type SearchParams = Promise<{
  page?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  approver?: string;
  sentBy?: string;
  issuedBy?: string;
  sort?: string;
  dir?: string;
}>;

export default async function BillsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page || "1", 10) || 1);
  const dateFrom = sp.dateFrom?.trim() || "";
  const dateTo = sp.dateTo?.trim() || "";
  const approver = sp.approver?.trim() || "";
  const sentBy = sp.sentBy?.trim() || "";
  const issuedBy = sp.issuedBy?.trim() || "";
  const parsedSort = parseBillSort(sp.sort, sp.dir);
  const sort = parsedSort?.sort ?? "";
  const dir = parsedSort?.dir ?? "";
  const [initial, owners] = await Promise.all([
    listBills({
      page,
      status: sp.status,
      dateFrom,
      dateTo,
      approver,
      sentBy,
      issuedBy,
      sort,
      dir,
    }),
    listOwnerOptions(),
  ]);
  const suggestedApprovalNo = initial.canUpload
    ? await suggestNextApprovalNumber(new Date().toISOString().slice(0, 10))
    : "";
  return (
    <BillsClient
      initial={initial}
      statusFilter={sp.status ?? "all"}
      dateFrom={dateFrom}
      dateTo={dateTo}
      approver={approver}
      sentBy={sentBy}
      issuedBy={issuedBy}
      sort={sort}
      dir={dir}
      owners={owners.map((o) => o.name)}
      suggestedApprovalNo={suggestedApprovalNo}
    />
  );
}
