"use client";

import { FormEvent, useMemo, useState, useTransition } from "react";
import { saveTallyEntryDate } from "@/lib/actions/tallyEntryDate";
import { formatDateDdMmYyyy } from "@/lib/domain/format";

function dateParts(iso: string) {
  const date = new Date(`${iso}T00:00:00.000Z`);
  return {
    weekday: date.toLocaleDateString("en-GB", {
      weekday: "long",
      timeZone: "UTC",
    }),
    day: String(Number(iso.slice(8, 10))).padStart(2, "0"),
    month: date.toLocaleDateString("en-GB", {
      month: "long",
      timeZone: "UTC",
    }),
    year: iso.slice(0, 4),
    compact: formatDateDdMmYyyy(iso),
  };
}

function todayInIndia(now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}

export function TallyEntryDateClient({
  savedDate,
}: {
  savedDate: string | null;
}) {
  const [draft, setDraft] = useState(savedDate ?? "");
  const [saved, setSaved] = useState(savedDate);
  const [error, setError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  const display = useMemo(() => (draft ? dateParts(draft) : null), [draft]);
  const unchanged = Boolean(draft) && draft === saved;
  const today = todayInIndia();
  const yesterday = addDays(today, -1);

  function chooseDate(next: string) {
    setDraft(next);
    setJustSaved(false);
    setError(null);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!draft) {
      setError("Select a date");
      return;
    }
    setError(null);
    setJustSaved(false);
    startTransition(async () => {
      try {
        const next = await saveTallyEntryDate(draft);
        setSaved(next.date);
        setDraft(next.date);
        setJustSaved(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not save the date");
      }
    });
  }

  return (
    <section className="tally-date-stage" aria-labelledby="tally-date-heading">
      <div className="tally-date-card">
        <div className="tally-date-banner">
          <p className="tally-date-banner-month" id="tally-date-heading">
            {display ? `${display.month} ${display.year}` : "Select a date"}
          </p>
        </div>

        {display ? (
          <div className="tally-date-hero" aria-live="polite">
            <p className="tally-date-weekday">{display.weekday}</p>
            <p className="tally-date-day">{display.day}</p>
            <p className="tally-date-compact">{display.compact}</p>
          </div>
        ) : (
          <div className="tally-date-hero is-empty" aria-live="polite">
            <span className="tally-date-empty-mark" aria-hidden="true">
              00
            </span>
            <p className="tally-date-empty">Select a date</p>
          </div>
        )}

        <form className="tally-date-form" onSubmit={onSubmit}>
          <label className="tally-date-field">
            <span>Date</span>
            <input
              type="date"
              lang="en-GB"
              className="field-input tally-date-input"
              value={draft}
              onChange={(event) => chooseDate(event.target.value)}
              required
            />
          </label>

          <div className="tally-date-shortcuts">
            <button
              type="button"
              className={`tally-date-chip${draft === yesterday ? " is-active" : ""}`}
              onClick={() => chooseDate(yesterday)}
            >
              Yesterday
            </button>
            <button
              type="button"
              className={`tally-date-chip${draft === today ? " is-active" : ""}`}
              onClick={() => chooseDate(today)}
            >
              Today
            </button>
          </div>

          <button
            type="submit"
            className="btn tally-date-save"
            disabled={pending || !draft || unchanged}
          >
            {pending ? "Saving…" : unchanged ? "Saved" : "Save date"}
          </button>
          {error ? <p className="tally-date-error">{error}</p> : null}
          {justSaved && !error ? (
            <p className="tally-date-ok">Saved.</p>
          ) : null}
        </form>
      </div>
    </section>
  );
}
