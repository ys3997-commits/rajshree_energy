import {
  currentFinancialYearRangeIst,
  currentMonthEndIst,
  currentMonthStartIst,
  lastMonthEndIst,
  lastMonthStartIst,
} from "@/lib/domain/dateRange";

export type ExpensesRangePreset = {
  id: "this-month" | "last-month" | "this-fy";
  label: string;
  dateFrom: string;
  dateTo: string;
};

export function expensesRangePresets(now = new Date()): ExpensesRangePreset[] {
  const fy = currentFinancialYearRangeIst(now);
  return [
    {
      id: "this-month",
      label: "This month",
      dateFrom: currentMonthStartIst(now),
      dateTo: currentMonthEndIst(now),
    },
    {
      id: "last-month",
      label: "Last month",
      dateFrom: lastMonthStartIst(now),
      dateTo: lastMonthEndIst(now),
    },
    {
      id: "this-fy",
      label: "This FY",
      dateFrom: fy.from,
      dateTo: fy.to,
    },
  ];
}

export function expensesRangeHref(
  basePath: string,
  dateFrom: string,
  dateTo: string,
): string {
  const params = new URLSearchParams();
  params.set("dateFrom", dateFrom);
  params.set("dateTo", dateTo);
  return `${basePath}?${params.toString()}`;
}

export function activeExpensesPreset(
  dateFrom: string,
  dateTo: string,
  presets: ExpensesRangePreset[] = expensesRangePresets(),
): ExpensesRangePreset["id"] | null {
  const match = presets.find(
    (preset) => preset.dateFrom === dateFrom && preset.dateTo === dateTo,
  );
  return match?.id ?? null;
}
