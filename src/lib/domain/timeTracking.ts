/**
 * Time Tracking rules: first Log In and last Log Out of each day, in India time.
 */

const IST_TIME_ZONE = "Asia/Kolkata";

/** No heartbeat for this long → treat last seen as Log Out (crash / power cut). */
export const STALE_MS = 60_000;
/** Drop redirect noise where Log Out is the same moment as Log In. */
export const REDIRECT_SPURIOUS_MS = 5_000;

/** Everyone works Monday to Saturday. Sunday is off. */
export const OFF_WEEKDAY = 0;

export type SessionRow = {
  staffId: string;
  loggedInAt: string;
  loggedOutAt: string | null;
  lastSeenAt: string | null;
};

export type DayAttendance = {
  date: string;
  loggedInAt: string | null;
  loggedOutAt: string | null;
};

export type MemberDayRow = {
  id: string;
  name: string;
  loggedInAt: string | null;
  loggedOutAt: string | null;
};

/** Calendar day in IST as YYYY-MM-DD. */
export function istDateString(date: Date): string {
  return date.toLocaleDateString("en-CA", { timeZone: IST_TIME_ZONE });
}

export function todayIst(now = new Date()): string {
  return istDateString(now);
}

export function addCalendarDays(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}

function weekdayOfCalendarDate(dateStr: string): number {
  const [year, month, day] = dateStr.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/** Sunday is off; every other day needs a sign-in. */
export function requiresLogin(dateStr: string): boolean {
  return weekdayOfCalendarDate(dateStr) !== OFF_WEEKDAY;
}

/** Clock time in IST, e.g. 03:28 AM. */
export function formatClock(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: IST_TIME_ZONE,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${read("hour").padStart(2, "0")}:${read("minute")} ${read("dayPeriod").toUpperCase()}`;
}

/**
 * Log Out time for a session:
 * 1) loggedOutAt from Log out or window/tab close
 * 2) else a stale lastSeenAt (power-off / crash)
 */
export function effectiveLogoutAt(
  session: SessionRow,
  nowMs: number,
): string | null {
  const loginMs = new Date(session.loggedInAt).getTime();
  if (Number.isNaN(loginMs)) return null;

  if (session.loggedOutAt) {
    const outMs = new Date(session.loggedOutAt).getTime();
    if (!Number.isNaN(outMs) && outMs - loginMs >= REDIRECT_SPURIOUS_MS) {
      return session.loggedOutAt;
    }
  }

  if (!session.lastSeenAt) return null;
  const seenMs = new Date(session.lastSeenAt).getTime();
  if (Number.isNaN(seenMs)) return null;
  if (seenMs - loginMs < REDIRECT_SPURIOUS_MS) return null;
  if (nowMs - seenMs >= STALE_MS) return session.lastSeenAt;
  return null;
}

/** Signed in right now: no Log Out, and the heartbeat is still fresh. */
export function isStillSignedIn(session: SessionRow, nowMs: number): boolean {
  if (session.loggedOutAt || !session.lastSeenAt) return false;
  const seenMs = new Date(session.lastSeenAt).getTime();
  return !Number.isNaN(seenMs) && nowMs - seenMs < STALE_MS;
}

/** First Log In and last Log Out per `staffId:YYYY-MM-DD`. */
export function attendanceByUserDay(
  sessions: SessionRow[],
  nowMs = Date.now(),
) {
  const firstLogin = new Map<string, string>();
  const lastLogout = new Map<string, string>();
  const latestSession = new Map<string, SessionRow>();

  for (const session of sessions) {
    const loginKey = `${session.staffId}:${istDateString(new Date(session.loggedInAt))}`;
    const currentLogin = firstLogin.get(loginKey);
    if (
      !currentLogin ||
      new Date(session.loggedInAt).getTime() < new Date(currentLogin).getTime()
    ) {
      firstLogin.set(loginKey, session.loggedInAt);
    }

    const latest = latestSession.get(loginKey);
    if (
      !latest ||
      new Date(session.loggedInAt).getTime() >=
        new Date(latest.loggedInAt).getTime()
    ) {
      latestSession.set(loginKey, session);
    }

    const logoutAt = effectiveLogoutAt(session, nowMs);
    if (!logoutAt) continue;
    const logoutKey = `${session.staffId}:${istDateString(new Date(logoutAt))}`;
    const currentLogout = lastLogout.get(logoutKey);
    if (
      !currentLogout ||
      new Date(logoutAt).getTime() > new Date(currentLogout).getTime()
    ) {
      lastLogout.set(logoutKey, logoutAt);
    }
  }

  // Latest sign-in of the day still open: show "—", not an earlier sign-out.
  // Today always counts (a paused background tab must not flip it); past days need a fresh heartbeat.
  const today = todayIst(new Date(nowMs));
  for (const [key, session] of latestSession) {
    const day = key.slice(key.indexOf(":") + 1);
    if (session.loggedOutAt) continue;
    if (day === today || isStillSignedIn(session, nowMs)) lastLogout.delete(key);
  }

  return { firstLogin, lastLogout };
}

/** One row per working day for one member, newest first. */
export function memberDayRows(input: {
  staffId: string;
  firstLogin: Map<string, string>;
  lastLogout: Map<string, string>;
  startDate?: string;
  endDate?: string;
  today?: string;
}): DayAttendance[] {
  const { staffId, firstLogin, lastLogout } = input;
  const prefix = `${staffId}:`;
  const dates = new Set<string>();
  for (const map of [firstLogin, lastLogout]) {
    for (const [key, at] of map) {
      if (key.startsWith(prefix)) dates.add(istDateString(new Date(at)));
    }
  }
  const sorted = [...dates].sort();
  if (sorted.length === 0) return [];

  const today = input.today ?? todayIst();
  const rangeStart = input.startDate || sorted[0];
  const rangeEnd = input.endDate || today;
  const from = rangeStart <= rangeEnd ? rangeStart : rangeEnd;
  const to = rangeStart <= rangeEnd ? rangeEnd : rangeStart;

  const rows: DayAttendance[] = [];
  for (let cursor = from; cursor <= to; cursor = addCalendarDays(cursor, 1)) {
    if (!requiresLogin(cursor)) continue;
    const key = `${staffId}:${cursor}`;
    rows.push({
      date: cursor,
      loggedInAt: firstLogin.get(key) ?? null,
      loggedOutAt: lastLogout.get(key) ?? null,
    });
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date));
}

export function logInLabel(row: { loggedInAt: string | null }): string {
  return row.loggedInAt ? formatClock(row.loggedInAt) : "Not Log In";
}

export function logOutLabel(row: { loggedOutAt: string | null }): string {
  return row.loggedOutAt ? formatClock(row.loggedOutAt) : "—";
}

function ddMmYyyy(date: string): string {
  const [year, month, day] = date.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

export function buildAllMembersMessage(
  date: string,
  rows: MemberDayRow[],
): string {
  const workDay = requiresLogin(date);
  return [
    "Time Tracking - All members",
    `Date: ${ddMmYyyy(date)}`,
    "",
    ...rows.map((row) => {
      const logIn = !workDay ? "Off" : logInLabel(row);
      const logOut = !workDay ? "—" : logOutLabel(row);
      return `${row.name}\nLog In: ${logIn}\nLog Out: ${logOut}`;
    }),
  ].join("\n\n");
}

export function buildMemberMessage(
  memberName: string,
  startDate: string,
  endDate: string,
  rows: DayAttendance[],
): string {
  const range =
    startDate && endDate
      ? `${ddMmYyyy(startDate)} to ${ddMmYyyy(endDate)}`
      : startDate
        ? `From ${ddMmYyyy(startDate)}`
        : endDate
          ? `Until ${ddMmYyyy(endDate)}`
          : "All dates";
  return [
    `Time Tracking - ${memberName}`,
    `Range: ${range}`,
    "",
    ...rows.map(
      (row) =>
        `${ddMmYyyy(row.date)}\nLog In: ${logInLabel(row)}\nLog Out: ${logOutLabel(row)}`,
    ),
  ].join("\n\n");
}

export function whatsAppLinks(text: string) {
  const encoded = encodeURIComponent(text);
  return {
    app: `whatsapp://send?text=${encoded}`,
    web: `https://web.whatsapp.com/send?text=${encoded}`,
  };
}
