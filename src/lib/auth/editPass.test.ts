import { describe, expect, it } from "vitest";
import {
  activeEditPassForPath,
  editPassStatus,
  pagesOpenToStaff,
  parseIstDateTimeLocal,
  withEditPass,
} from "./editPass";

describe("parseIstDateTimeLocal", () => {
  it("reads the clock time as India time", () => {
    expect(parseIstDateTimeLocal("2026-12-18T18:00")?.toISOString()).toBe(
      "2026-12-18T12:30:00.000Z",
    );
    expect(parseIstDateTimeLocal("18 Dec 2026")).toBeNull();
  });
});

describe("editPassStatus", () => {
  const start = new Date("2026-12-18T12:30:00.000Z");
  const end = new Date("2026-12-18T14:30:00.000Z");

  it("is active only inside the window while the page is still open", () => {
    expect(
      editPassStatus(
        { startsAt: start, endsAt: end, revokedAt: null, pageOpen: true },
        new Date("2026-12-18T13:00:00.000Z"),
      ),
    ).toBe("active");
    expect(
      editPassStatus(
        { startsAt: start, endsAt: end, revokedAt: null, pageOpen: false },
        new Date("2026-12-18T13:00:00.000Z"),
      ),
    ).toBe("no-access");
    expect(
      editPassStatus(
        { startsAt: start, endsAt: end, revokedAt: new Date(), pageOpen: true },
        new Date("2026-12-18T13:00:00.000Z"),
      ),
    ).toBe("cancelled");
    expect(
      editPassStatus(
        { startsAt: start, endsAt: end, revokedAt: null, pageOpen: true },
        end,
      ),
    ).toBe("ended");
  });
});

describe("pagesOpenToStaff", () => {
  it("lists only pages that person can already open", () => {
    const pages = pagesOpenToStaff(["dispatches-complete", "payments-transactions"], []);
    const keys = pages.map((page) => page.key);
    expect(keys).toContain("dispatches-complete");
    expect(keys).toContain("payments-transactions");
    expect(keys).not.toContain("dispatches-reconciliation");
    expect(keys).not.toContain("orders");
  });
});

describe("withEditPass", () => {
  it("does not turn a delete allow into something new, and does unlock edit", () => {
    const access = {
      kind: "staff" as const,
      editPasses: [{ pageKey: "book-expenses" }],
    };
    expect(withEditPass(access, ["book-expenses"], false)).toBe(true);
    expect(withEditPass(access, ["taxes"], false)).toBe(false);
  });
});

describe("activeEditPassForPath", () => {
  it("matches the page the person is on", () => {
    const pass = activeEditPassForPath(
      [
        { pageKey: "dispatches-complete", endsAt: "2026-12-18T14:30:00.000Z" },
        { pageKey: "payments-transactions", endsAt: "2026-12-18T16:30:00.000Z" },
      ],
      "/dispatches",
    );
    expect(pass?.pageKey).toBe("dispatches-complete");
    expect(
      activeEditPassForPath(
        [{ pageKey: "dispatches-complete", endsAt: "2026-12-18T14:30:00.000Z" }],
        "/payments",
      ),
    ).toBeNull();
  });
});
