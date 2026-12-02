import { describe, expect, it } from "vitest";
import {
  attendanceByUserDay,
  buildAllMembersMessage,
  effectiveLogoutAt,
  formatClock,
  memberDayRows,
  requiresLogin,
  type SessionRow,
} from "./timeTracking";

// 2026-03-02 is a Monday, 2026-03-01 a Sunday. IST is UTC+5:30.
const session = (over: Partial<SessionRow>): SessionRow => ({
  staffId: "a",
  loggedInAt: "2026-03-02T04:00:00.000Z", // 09:30 AM IST
  loggedOutAt: null,
  lastSeenAt: null,
  ...over,
});

describe("clock and working days", () => {
  it("formats IST clock time", () => {
    expect(formatClock("2026-03-02T04:00:00.000Z")).toBe("09:30 AM");
    expect(formatClock("2026-03-02T12:15:00.000Z")).toBe("05:45 PM");
  });

  it("treats Sunday as off", () => {
    expect(requiresLogin("2026-03-01")).toBe(false);
    expect(requiresLogin("2026-03-02")).toBe(true);
  });
});

describe("effectiveLogoutAt", () => {
  const now = new Date("2026-03-02T12:00:00.000Z").getTime();

  it("uses the recorded Log Out", () => {
    const out = "2026-03-02T11:00:00.000Z";
    expect(effectiveLogoutAt(session({ loggedOutAt: out }), now)).toBe(out);
  });

  it("ignores a Log Out within seconds of Log In", () => {
    const row = session({ loggedOutAt: "2026-03-02T04:00:02.000Z" });
    expect(effectiveLogoutAt(row, now)).toBeNull();
  });

  it("falls back to a stale heartbeat, not a fresh one", () => {
    const stale = session({ lastSeenAt: "2026-03-02T10:00:00.000Z" });
    expect(effectiveLogoutAt(stale, now)).toBe("2026-03-02T10:00:00.000Z");
    const fresh = session({ lastSeenAt: "2026-03-02T11:59:30.000Z" });
    expect(effectiveLogoutAt(fresh, now)).toBeNull();
  });
});

describe("attendanceByUserDay", () => {
  it("keeps the first Log In and last Log Out of the day", () => {
    const now = new Date("2026-03-03T00:00:00.000Z").getTime();
    const { firstLogin, lastLogout } = attendanceByUserDay(
      [
        session({
          loggedInAt: "2026-03-02T09:00:00.000Z",
          loggedOutAt: "2026-03-02T11:00:00.000Z",
        }),
        session({
          loggedInAt: "2026-03-02T04:00:00.000Z",
          loggedOutAt: "2026-03-02T06:00:00.000Z",
        }),
      ],
      now,
    );
    expect(firstLogin.get("a:2026-03-02")).toBe("2026-03-02T04:00:00.000Z");
    expect(lastLogout.get("a:2026-03-02")).toBe("2026-03-02T11:00:00.000Z");
  });

  it("shows no Log Out while the latest sign-in is still open", () => {
    const now = new Date("2026-03-02T06:00:30.000Z").getTime();
    const { firstLogin, lastLogout } = attendanceByUserDay(
      [
        session({
          loggedInAt: "2026-03-02T04:00:00.000Z",
          loggedOutAt: "2026-03-02T05:00:00.000Z",
        }),
        session({
          loggedInAt: "2026-03-02T05:30:00.000Z",
          lastSeenAt: "2026-03-02T06:00:00.000Z",
        }),
      ],
      now,
    );
    expect(firstLogin.get("a:2026-03-02")).toBe("2026-03-02T04:00:00.000Z");
    expect(lastLogout.has("a:2026-03-02")).toBe(false);
  });

  it("keeps the dash today even when the heartbeat has paused", () => {
    const now = new Date("2026-03-02T12:00:00.000Z").getTime();
    const { lastLogout } = attendanceByUserDay(
      [
        session({
          loggedInAt: "2026-03-02T04:00:00.000Z",
          lastSeenAt: "2026-03-02T05:00:00.000Z",
        }),
      ],
      now,
    );
    expect(lastLogout.has("a:2026-03-02")).toBe(false);
  });

  it("shows the last Log Out for a past day whose sign-in went stale", () => {
    const now = new Date("2026-03-04T00:00:00.000Z").getTime();
    const { lastLogout } = attendanceByUserDay(
      [
        session({
          loggedInAt: "2026-03-02T04:00:00.000Z",
          lastSeenAt: "2026-03-02T05:00:00.000Z",
        }),
      ],
      now,
    );
    expect(lastLogout.get("a:2026-03-02")).toBe("2026-03-02T05:00:00.000Z");
  });
});

describe("memberDayRows", () => {
  it("lists working days newest first and skips Sunday", () => {
    const now = new Date("2026-03-04T00:00:00.000Z").getTime();
    const { firstLogin, lastLogout } = attendanceByUserDay(
      [
        session({
          loggedInAt: "2026-02-28T04:00:00.000Z", // Saturday
          loggedOutAt: "2026-02-28T12:00:00.000Z",
        }),
        session({
          loggedInAt: "2026-03-02T04:00:00.000Z", // Monday
          loggedOutAt: "2026-03-02T12:00:00.000Z",
        }),
      ],
      now,
    );
    const rows = memberDayRows({
      staffId: "a",
      firstLogin,
      lastLogout,
      today: "2026-03-03",
    });
    expect(rows.map((row) => row.date)).toEqual([
      "2026-03-03",
      "2026-03-02",
      "2026-02-28",
    ]);
    expect(rows[0].loggedInAt).toBeNull();
    expect(rows[1].loggedInAt).toBe("2026-03-02T04:00:00.000Z");
  });

  it("returns nothing for a member who never signed in", () => {
    expect(
      memberDayRows({
        staffId: "x",
        firstLogin: new Map(),
        lastLogout: new Map(),
      }),
    ).toEqual([]);
  });
});

describe("buildAllMembersMessage", () => {
  it("shows Not Log In and Off correctly", () => {
    const rows = [
      {
        id: "a",
        name: "Asha",
        loggedInAt: "2026-03-02T04:00:00.000Z",
        loggedOutAt: null,
      },
      { id: "b", name: "Ravi", loggedInAt: null, loggedOutAt: null },
    ];
    const monday = buildAllMembersMessage("2026-03-02", rows);
    expect(monday).toContain("Asha\nLog In: 09:30 AM\nLog Out: —");
    expect(monday).toContain("Ravi\nLog In: Not Log In\nLog Out: —");
    expect(buildAllMembersMessage("2026-03-01", rows)).toContain(
      "Ravi\nLog In: Off\nLog Out: —",
    );
  });
});
