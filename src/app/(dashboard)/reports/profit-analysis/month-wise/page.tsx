import { listProfitAnalysisMonthReport } from "@/lib/actions/reports";
import {
  currentFinancialYearRangeIst,
} from "@/lib/domain/dateRange";
import { ProfitAnalysisList } from "../ProfitAnalysisList";

type SearchParams = Promise<{
  dateFrom?: string;
  dateTo?: string;
}>;

export default async function ProfitAnalysisMonthWisePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const sp = await searchParams;
  const fy = currentFinancialYearRangeIst();
  const firstVisit = sp.dateFrom === undefined && sp.dateTo === undefined;
  const dateFrom = firstVisit ? fy.from : sp.dateFrom?.trim() || "";
  const dateTo = firstVisit ? fy.to : sp.dateTo?.trim() || "";

  const rows = await listProfitAnalysisMonthReport({
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  });

  return (
    <ProfitAnalysisList
      view="month"
      rows={rows}
      dateFrom={dateFrom}
      dateTo={dateTo}
    />
  );
}
