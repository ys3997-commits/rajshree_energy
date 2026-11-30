import { notFound } from "next/navigation";
import { getExpensesAnalysisDetail } from "@/lib/actions/expensesAnalysis";
import {
  currentMonthEndIst,
  currentMonthStartIst,
} from "@/lib/domain/dateRange";
import { ExpensesAnalysisDetail } from "./ExpensesAnalysisDetail";

type SearchParams = Promise<{
  dateFrom?: string;
  dateTo?: string;
}>;

export default async function ExpensesAnalysisDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: SearchParams;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const dateFrom = sp.dateFrom?.trim() || currentMonthStartIst();
  const dateTo = sp.dateTo?.trim() || currentMonthEndIst();

  const detail = await getExpensesAnalysisDetail(id, { dateFrom, dateTo });
  if (!detail) notFound();

  return (
    <ExpensesAnalysisDetail
      expense={detail.expense}
      rows={detail.rows}
      totalAmount={detail.totalAmount}
      saleQuantity={detail.saleQuantity}
      expensesPerSaleMt={detail.expensesPerSaleMt}
      dateFrom={dateFrom}
      dateTo={dateTo}
    />
  );
}
