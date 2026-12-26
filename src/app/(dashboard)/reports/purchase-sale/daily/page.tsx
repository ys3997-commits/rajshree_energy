import { listPurchaseSaleReport } from "@/lib/actions/reports";
import { resolveReportDateRange } from "@/lib/domain/dateRange";
import { PurchaseSaleList } from "../PurchaseSaleList";

type SearchParams = Promise<{
  dateFrom?: string;
  dateTo?: string;
}>;

export default async function PurchaseSaleDailyPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const sp = await searchParams;
  const { dateFrom, dateTo } = resolveReportDateRange(sp.dateFrom, sp.dateTo);

  const rows = await listPurchaseSaleReport({
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  });

  return (
    <PurchaseSaleList
      view="daily"
      rows={rows}
      dateFrom={dateFrom}
      dateTo={dateTo}
    />
  );
}
