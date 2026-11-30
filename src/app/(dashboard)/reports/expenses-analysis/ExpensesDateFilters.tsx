"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  activeExpensesPreset,
  expensesRangeHref,
  expensesRangePresets,
} from "./expensesRange";

export function ExpensesDateFilters({
  basePath,
  dateFrom,
  dateTo,
}: {
  basePath: string;
  dateFrom: string;
  dateTo: string;
}) {
  const presets = useMemo(() => expensesRangePresets(), []);
  const [from, setFrom] = useState(dateFrom);
  const [to, setTo] = useState(dateTo);

  useEffect(() => {
    setFrom(dateFrom);
    setTo(dateTo);
  }, [dateFrom, dateTo]);

  const activePreset = activeExpensesPreset(from, to, presets);

  return (
    <>
      <div className="expenses-preset-row" role="group" aria-label="Date presets">
        {presets.map((preset) => (
          <Link
            key={preset.id}
            href={expensesRangeHref(basePath, preset.dateFrom, preset.dateTo)}
            className={`expenses-preset-chip${
              activePreset === preset.id ? " is-active" : ""
            }`}
            onClick={() => {
              setFrom(preset.dateFrom);
              setTo(preset.dateTo);
            }}
          >
            {preset.label}
          </Link>
        ))}
      </div>
      <form
        className="sale-analysis-date-form"
        method="get"
        key={`${dateFrom}|${dateTo}`}
      >
        <label>
          Start Date
          <input
            type="date"
            name="dateFrom"
            value={from}
            max={to || undefined}
            onChange={(event) => setFrom(event.target.value)}
          />
        </label>
        <label>
          End Date
          <input
            type="date"
            name="dateTo"
            value={to}
            min={from || undefined}
            onChange={(event) => setTo(event.target.value)}
          />
        </label>
        <button type="submit" className="btn">
          Apply dates
        </button>
      </form>
    </>
  );
}
