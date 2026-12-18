import type { DocumentGroup } from "@/app/(dashboard)/documents/documentEntities";
import {
  APP_PAGES,
  documentGroupPageKey,
  documentMemberPageKey,
  expandStaffPageKeys,
  GRANTABLE_PAGES,
  REPORT_ACCESS_GROUPS,
  canAccessPath,
  staffCanOpenPageKey,
  type AppPage,
} from "@/lib/auth/pages";

export type EditPassWindow = { pageKey: string; endsAt: string };

export type EditPassStatus =
  | "active"
  | "scheduled"
  | "ended"
  | "cancelled"
  | "no-access";

const IST_LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export function hasEditPass(
  access: { kind: string; editPasses?: { pageKey: string }[] },
  pageKey: string,
): boolean {
  if (access.kind !== "staff") return false;
  return (access.editPasses ?? []).some((pass) => pass.pageKey === pageKey);
}

export function hasEditPassForAny(
  access: { kind: string; editPasses?: { pageKey: string }[] },
  pageKeys: string[],
): boolean {
  return pageKeys.some((pageKey) => hasEditPass(access, pageKey));
}

/** Keep an existing allow, or allow it because an edit pass covers one of these pages. */
export function withEditPass(
  access: { kind: string; editPasses?: { pageKey: string }[] },
  pageKeys: string[],
  alreadyAllowed: boolean,
): boolean {
  if (alreadyAllowed) return true;
  return hasEditPassForAny(access, pageKeys);
}

export function parseIstDateTimeLocal(value: string): Date | null {
  if (!IST_LOCAL.test(value)) return null;
  const date = new Date(`${value}:00+05:30`);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

export function formatIstDateTimeLocal(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

export function formatIstDateTime(value: Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(value);
}

export function editPassStatus(
  pass: {
    startsAt: Date;
    endsAt: Date;
    revokedAt: Date | null;
    pageOpen: boolean;
  },
  now: Date,
): EditPassStatus {
  if (pass.revokedAt) return "cancelled";
  if (now >= pass.endsAt) return "ended";
  if (!pass.pageOpen) return "no-access";
  if (now < pass.startsAt) return "scheduled";
  return "active";
}

function qualifiedPageLabel(page: AppPage): string {
  if (page.dispatchSubPage) return `Dispatch — ${page.label}`;
  if (page.updateSubPage) return `Update — ${page.label}`;
  if (page.bankSubPage) return `Bank — ${page.label}`;
  if (page.masterBankSubPage) return `Master — Bank — ${page.label}`;
  if (page.masterOptionsSubPage) return `Options — ${page.label}`;
  if (page.masterSubPage) return `Master — ${page.label}`;
  if (page.reportSubPage) {
    const group = REPORT_ACCESS_GROUPS.find((item) =>
      item.pages.some((report) => report.key === page.key),
    );
    return group
      ? `Reports — ${group.label} — ${page.label}`
      : `Reports — ${page.label}`;
  }
  return page.label;
}

export type GrantableEditPage = { key: string; label: string };

export function pagesOpenToStaff(
  pageKeys: string[],
  documentGroups: DocumentGroup[],
): GrantableEditPage[] {
  const pages: GrantableEditPage[] = [];
  const seen = new Set<string>();
  const add = (key: string, label: string) => {
    if (seen.has(key)) return;
    seen.add(key);
    pages.push({ key, label });
  };

  for (const page of GRANTABLE_PAGES) {
    if (!staffCanOpenPageKey(pageKeys, page.key)) continue;
    add(page.key, qualifiedPageLabel(page));
  }

  const expanded = expandStaffPageKeys(pageKeys);
  for (const group of documentGroups) {
    const groupKey = documentGroupPageKey(group.kind);
    if (expanded.includes("documents") || expanded.includes(groupKey)) {
      add(groupKey, `Documents — ${group.label}`);
    }
    for (const entity of group.entities) {
      const key = documentMemberPageKey(group.kind, entity.slug);
      if (!staffCanOpenPageKey(pageKeys, key)) continue;
      add(key, `Documents — ${group.label} — ${entity.label}`);
    }
  }

  pages.sort((a, b) => a.label.localeCompare(b.label));
  return pages;
}

export function labelForPageKey(
  pageKey: string,
  documentGroups: DocumentGroup[],
): string {
  const match = pagesOpenToStaff([pageKey], documentGroups).find(
    (page) => page.key === pageKey,
  );
  if (match) return match.label;
  const page = APP_PAGES.find((item) => item.key === pageKey);
  return page ? qualifiedPageLabel(page) : pageKey;
}

export function activeEditPassForPath(
  passes: EditPassWindow[],
  pathname: string,
): EditPassWindow | null {
  const matches = passes.filter((pass) =>
    canAccessPath([pass.pageKey], pathname),
  );
  if (matches.length === 0) return null;
  matches.sort((a, b) => {
    if (b.pageKey.length !== a.pageKey.length) {
      return b.pageKey.length - a.pageKey.length;
    }
    return a.endsAt < b.endsAt ? 1 : -1;
  });
  return matches[0] ?? null;
}
