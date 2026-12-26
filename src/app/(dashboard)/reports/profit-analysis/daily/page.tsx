import { listProfitAnalysisReport } from "@/lib/actions/reports";
import { resolveReportDateRange } from "@/lib/domain/dateRange";
import { ProfitAnalysisList } from "../ProfitAnalysisList";

type SearchParams = Promise<{
  dateFrom?: string;
  dateTo?: string;
}>;

export default async function ProfitAnalysisDailyPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const sp = await searchParams;
  const { dateFrom, dateTo } = resolveReportDateRange(sp.dateFrom, sp.dateTo);

  const rows = await listProfitAnalysisReport({
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  });

  return (
    <ProfitAnalysisList
      view="daily"
      rows={rows}
      dateFrom={dateFrom}
      dateTo={dateTo}
    />
  );
}
