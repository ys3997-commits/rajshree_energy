import { listExpensesAnalysis } from "@/lib/actions/expensesAnalysis";
import {
  currentMonthEndIst,
  currentMonthStartIst,
} from "@/lib/domain/dateRange";
import { ExpensesAnalysisList } from "./ExpensesAnalysisList";

type SearchParams = Promise<{
  dateFrom?: string;
  dateTo?: string;
}>;

export default async function ExpensesAnalysisPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const sp = await searchParams;
  const dateFrom = sp.dateFrom?.trim() || currentMonthStartIst();
  const dateTo = sp.dateTo?.trim() || currentMonthEndIst();

  const summary = await listExpensesAnalysis({ dateFrom, dateTo });

  return (
    <ExpensesAnalysisList
      rows={summary.rows}
      saleQuantity={summary.saleQuantity}
      averageExpensesTotal={summary.averageExpenses}
      dateFrom={dateFrom}
      dateTo={dateTo}
    />
  );
}
