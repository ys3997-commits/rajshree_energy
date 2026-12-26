import { listPurchaseSaleMonthReport } from "@/lib/actions/reports";
import { currentFinancialYearRangeIst } from "@/lib/domain/dateRange";
import { PurchaseSaleList } from "../PurchaseSaleList";

type SearchParams = Promise<{
  dateFrom?: string;
  dateTo?: string;
}>;

export default async function PurchaseSaleMonthWisePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const sp = await searchParams;
  const fy = currentFinancialYearRangeIst();
  const firstVisit = sp.dateFrom === undefined && sp.dateTo === undefined;
  const dateFrom = firstVisit ? fy.from : sp.dateFrom?.trim() || "";
  const dateTo = firstVisit ? fy.to : sp.dateTo?.trim() || "";

  const rows = await listPurchaseSaleMonthReport({
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  });

  return (
    <PurchaseSaleList
      view="month"
      rows={rows}
      dateFrom={dateFrom}
      dateTo={dateTo}
    />
  );
}