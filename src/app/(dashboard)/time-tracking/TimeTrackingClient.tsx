"use client";

import { useMemo, useState } from "react";
import { TableDownloadButtons } from "@/components/TableDownloadButtons";
import { formatDateDdMmYyyy } from "@/lib/domain/format";
import {
  attendanceByUserDay,
  buildAllMembersMessage,
  buildMemberMessage,
  isLateLogin,
  logInLabel,
  logOutLabel,
  memberDayRows,
  requiresLogin,
  todayIst,
  whatsAppLinks,
  type MemberDayRow,
  type SessionRow,
} from "@/lib/domain/timeTracking";
import type { ExportColumn, ExportRow } from "@/lib/export/tableDownload";
import { openWhatsAppMessage } from "@/lib/domain/whatsappWeb";
import type { TimeTrackingMember } from "./loadTimeTracking";

type Tab = "all" | "member";

const exportColumns: ExportColumn[] = [
  { key: "date", header: "Date" },
  { key: "logIn", header: "Log In" },
  { key: "logOut", header: "Log Out" },
];

function fileSafe(name: string) {
  return (
    name
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase() || "member"
  );
}

function shareOnWhatsApp(text: string) {
  openWhatsAppMessage(whatsAppLinks(text));
}

export function TimeTrackingClient({
  canViewAll,
  selfId,
  members,
  sessions,
}: {
  canViewAll: boolean;
  selfId: string | null;
  members: TimeTrackingMember[];
  sessions: SessionRow[];
}) {
  const [today] = useState(() => todayIst());
  const [nowMs] = useState(() => Date.now());
  const [tab, setTab] = useState<Tab>("all");
  const [allDate, setAllDate] = useState(today);
  const [memberId, setMemberId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const { firstLogin, lastLogout } = useMemo(
    () => attendanceByUserDay(sessions, nowMs),
    [sessions, nowMs],
  );

  const viewDate = allDate || today;
  const allRows = useMemo<MemberDayRow[]>(
    () =>
      members.map((member) => {
        const key = `${member.id}:${viewDate}`;
        return {
          id: member.id,
          name: member.name,
          loggedInAt: firstLogin.get(key) ?? null,
          loggedOutAt: lastLogout.get(key) ?? null,
        };
      }),
    [members, firstLogin, lastLogout, viewDate],
  );

  const detailId = canViewAll ? (tab === "member" ? memberId : "") : (selfId ?? "");
  const detailName = members.find((m) => m.id === detailId)?.name ?? "";
  const dayRows = useMemo(
    () =>
      detailId
        ? memberDayRows({
            staffId: detailId,
            firstLogin,
            lastLogout,
            startDate,
            endDate,
            today,
          })
        : [],
    [detailId, firstLogin, lastLogout, startDate, endDate, today],
  );

  const hasSessions = useMemo(
    () => sessions.some((session) => session.staffId === detailId),
    [sessions, detailId],
  );

  const exportRows: ExportRow[] = dayRows.map((row) => ({
    date: formatDateDdMmYyyy(row.date),
    logIn: logInLabel(row),
    logOut: logOutLabel(row),
  }));

  const showAll = canViewAll && tab === "all";
  const showDetail = !showAll && Boolean(detailId);

  return (
    <div>
      {canViewAll ? (
        <div
          className="segment-control"
          role="tablist"
          aria-label="Time Tracking view"
          style={{ marginBottom: "1rem" }}
        >
          {(
            [
              ["all", "All members"],
              ["member", "One member"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              className={`segment-option${tab === value ? " segment-option-selected" : ""}`}
              onClick={() => setTab(value)}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      {showAll ? (
        <form className="filters" onSubmit={(e) => e.preventDefault()}>
          <label>
            Date
            <input
              type="date"
              className="field-input"
              value={allDate}
              max={today}
              onChange={(e) => setAllDate(e.target.value || today)}
            />
          </label>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={allRows.length === 0}
            onClick={() =>
              shareOnWhatsApp(buildAllMembersMessage(viewDate, allRows))
            }
          >
            WhatsApp
          </button>
        </form>
      ) : null}

      {canViewAll && tab === "member" ? (
        <form className="filters" onSubmit={(e) => e.preventDefault()}>
          <label>
            Member
            <select
              className="field-input"
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
            >
              <option value="">Select a member</option>
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Start Date
            <input
              type="date"
              className="field-input"
              value={startDate}
              max={endDate || today}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </label>
          <label>
            End Date
            <input
              type="date"
              className="field-input"
              value={endDate}
              min={startDate || undefined}
              max={today}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </label>
          {detailId ? (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={dayRows.length === 0}
                onClick={() =>
                  shareOnWhatsApp(
                    buildMemberMessage(detailName, startDate, endDate, dayRows),
                  )
                }
              >
                WhatsApp
              </button>
              <TableDownloadButtons
                title={`Time Tracking - ${detailName}`}
                filenameBase={`${fileSafe(detailName)}-time-tracking`}
                columns={exportColumns}
                rows={exportRows}
              />
            </>
          ) : null}
        </form>
      ) : null}

      {showAll ? (
        members.length === 0 ? (
          <p className="page-subtitle">
            No team members with a login yet. Add them under Team Members to see
            sign-in and sign-out times here.
          </p>
        ) : (
          <div className="table-wrap">
            <div className="table-h-scroll">
              <table className="data">
                <thead>
                  <tr>
                    <th>Member Name</th>
                    <th>Log In</th>
                    <th>Log Out</th>
                  </tr>
                </thead>
                <tbody>
                  {allRows.map((row) => {
                    const workDay = requiresLogin(viewDate);
                    const late =
                      workDay &&
                      (!row.loggedInAt || isLateLogin(row.loggedInAt));
                    return (
                      <tr key={row.id} className={late ? "time-late" : undefined}>
                        <td>{row.name}</td>
                        <td>{workDay ? logInLabel(row) : "Off"}</td>
                        <td>{workDay ? logOutLabel(row) : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : canViewAll && !detailId ? (
        <p className="page-subtitle">
          Choose a team member to see their first sign-in and last sign-out on
          each date.
        </p>
      ) : showDetail && dayRows.length === 0 ? (
        <p className="page-subtitle">
          {hasSessions
            ? "No rows in this date range. Try a different start or end date."
            : "No sign-in activity yet. Times appear here after sign-in."}
        </p>
      ) : showDetail ? (
        <div>
          <h2 className="extra-information-title" style={{ margin: "0 0 0.75rem" }}>
            {detailName}
          </h2>
          {!canViewAll ? (
            <div className="filters" style={{ marginBottom: "1rem" }}>
              <label>
                Start Date
                <input
                  type="date"
                  className="field-input"
                  value={startDate}
                  max={endDate || today}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </label>
              <label>
                End Date
                <input
                  type="date"
                  className="field-input"
                  value={endDate}
                  min={startDate || undefined}
                  max={today}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </label>
            </div>
          ) : null}
          <div className="table-wrap">
            <div className="table-h-scroll">
              <table className="data">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Log In</th>
                    <th>Log Out</th>
                  </tr>
                </thead>
                <tbody>
                  {dayRows.map((row) => {
                    const late = row.loggedInAt
                      ? isLateLogin(row.loggedInAt)
                      : true;
                    return (
                      <tr key={row.date} className={late ? "time-late" : undefined}>
                        <td>{formatDateDdMmYyyy(row.date)}</td>
                        <td>{logInLabel(row)}</td>
                        <td>{logOutLabel(row)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
