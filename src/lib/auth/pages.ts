import {
  MASTER_OPTION_CATEGORIES,
  optionsHref,
} from "@/app/(dashboard)/options/optionsCategories";

export type PageGroup = "Pages" | "Reports";

export type AppPage = {
  key: string;
  href: string;
  label: string;
  group: PageGroup;
  /** Owner-only. Never granted to staff. */
  ownerOnly?: boolean;
  /** Shown under Update on the Team access page, not as a top-level row. */
  updateSubPage?: boolean;
  /** Shown under Dispatch on the Team access page, not as a top-level row. */
  dispatchSubPage?: boolean;
  /** Shown under Bank on the Team access page, not as a top-level row. */
  bankSubPage?: boolean;
  /** Shown under Master on the Team access page, not as a top-level row. */
  masterSubPage?: boolean;
  /** Shown under Master → Options on the Team access page. */
  masterOptionsSubPage?: boolean;
  /** Shown under Master → Bank on the Team access page. */
  masterBankSubPage?: boolean;
  /** Shown under Reports on the Team access page, not as a top-level row. */
  reportSubPage?: boolean;
};

export const LEGACY_UPDATE_PAGE_KEY = "update";
export const LEGACY_BANK_PAGE_KEY = "payments";
export const LEGACY_OPTIONS_PAGE_KEY = "options";
export const LEGACY_DISPATCH_PAGE_KEY = "dispatches";

export const DISPATCH_SUB_PAGES = [
  {
    key: "dispatches-complete",
    href: "/dispatches",
    label: "Complete Dispatch",
    group: "Pages" as const,
    dispatchSubPage: true,
  },
  {
    key: "dispatches-reconciliation",
    href: "/dispatches/reconciliation",
    label: "Reconciliation",
    group: "Pages" as const,
    dispatchSubPage: true,
  },
] satisfies AppPage[];

export const DISPATCH_SUB_PAGE_KEYS = DISPATCH_SUB_PAGES.map((page) => page.key);

export const UPDATE_SUB_PAGES = [
  {
    key: "update-purchase",
    href: "/update/purchase",
    label: "Purchases",
    group: "Pages" as const,
    updateSubPage: true,
  },
  {
    key: "update-sale",
    href: "/update/sale",
    label: "Sales",
    group: "Pages" as const,
    updateSubPage: true,
  },
  {
    key: "update-transport",
    href: "/update/transport",
    label: "Transport",
    group: "Pages" as const,
    updateSubPage: true,
  },
  {
    key: "update-tally",
    href: "/update/tally",
    label: "Tally Entry",
    group: "Pages" as const,
    updateSubPage: true,
  },
  {
    key: "update-tally-date",
    href: "/update/tally-date",
    label: "Tally Entry Date",
    group: "Pages" as const,
    updateSubPage: true,
  },
] satisfies AppPage[];

export const UPDATE_SUB_PAGE_KEYS = UPDATE_SUB_PAGES.map((page) => page.key);

export const BANK_SUB_PAGES = [
  {
    key: "payments-transactions",
    href: "/payments",
    label: "Debtors & Creditors Transactions",
    group: "Pages" as const,
    bankSubPage: true,
  },
  {
    key: "bank-transfer",
    href: "/payments/transaction",
    label: "Current–Current Transfer",
    group: "Pages" as const,
    bankSubPage: true,
  },
  {
    key: "txn-saving-account",
    href: "/payments/txn-saving",
    label: "Current–Savings Transfer",
    group: "Pages" as const,
    bankSubPage: true,
  },
  {
    key: "unallocated-receipt",
    href: "/payments/unallocated-receipt",
    label: "Unallocated Receipt A/c",
    group: "Pages" as const,
    bankSubPage: true,
  },
  {
    key: "book-expenses",
    href: "/payments/book-expenses",
    label: "Expenses",
    group: "Pages" as const,
    bankSubPage: true,
  },
  {
    key: "taxes",
    href: "/payments/taxes",
    label: "Taxes",
    group: "Pages" as const,
    bankSubPage: true,
  },
] satisfies AppPage[];

export const BANK_SUB_PAGE_KEYS = BANK_SUB_PAGES.map((page) => page.key);

export const MASTER_BANK_SUB_PAGES = [
  {
    key: "bank-accounts",
    href: "/bank-accounts",
    label: "Create Bank Account",
    group: "Pages" as const,
    masterSubPage: true,
    masterBankSubPage: true,
  },
  {
    key: "bank-account-types",
    href: "/bank-accounts/types",
    label: "Type of Bank Account",
    group: "Pages" as const,
    masterSubPage: true,
    masterBankSubPage: true,
  },
  {
    key: "options-indirect-expenses",
    href: optionsHref("indirectExpenses"),
    label: "Indirect Expenses",
    group: "Pages" as const,
    masterSubPage: true,
    masterBankSubPage: true,
  },
  {
    key: "options-government-taxes",
    href: optionsHref("governmentTaxes"),
    label: "Government Taxes",
    group: "Pages" as const,
    masterSubPage: true,
    masterBankSubPage: true,
  },
] satisfies AppPage[];

export const MASTER_BANK_SUB_PAGE_KEYS = MASTER_BANK_SUB_PAGES.map(
  (page) => page.key,
);

export const MASTER_BANK_GROUP = {
  id: "bank",
  label: "Bank",
  pages: MASTER_BANK_SUB_PAGES.map((page) => ({
    key: page.key,
    label: page.label,
  })),
};

export const MASTER_SUB_PAGES = [
  ...MASTER_BANK_SUB_PAGES,
  {
    key: "vessels",
    href: "/vessels",
    label: "Vessels",
    group: "Pages" as const,
    masterSubPage: true,
  },
  {
    key: "customers",
    href: "/customers",
    label: "Customers",
    group: "Pages" as const,
    masterSubPage: true,
  },
  {
    key: "documents",
    href: "/documents",
    label: "Documents",
    group: "Pages" as const,
    masterSubPage: true,
  },
  {
    key: "investments",
    href: "/investments",
    label: "Investment",
    group: "Pages" as const,
    masterSubPage: true,
  },
  {
    key: "qualities",
    href: "/qualities",
    label: "Qualities",
    group: "Pages" as const,
    masterSubPage: true,
  },
  {
    key: "transporters",
    href: "/transporters",
    label: "Transporters",
    group: "Pages" as const,
    masterSubPage: true,
  },
  {
    key: "veg",
    href: "/veg",
    label: "Veg",
    group: "Pages" as const,
    masterSubPage: true,
  },
] satisfies AppPage[];

export const MASTER_SUB_PAGE_KEYS = MASTER_SUB_PAGES.map((page) => page.key);

export const MASTER_ENTITY_SUB_PAGES = MASTER_SUB_PAGES.filter(
  (page) => !("masterBankSubPage" in page && page.masterBankSubPage),
);

export const MASTER_OPTIONS_SUB_PAGES = MASTER_OPTION_CATEGORIES.map(
  (category) => ({
    key: `options-${category.slug}`,
    href: optionsHref(category.id),
    label: category.label,
    group: "Pages" as const,
    masterOptionsSubPage: true,
  }),
) satisfies AppPage[];

export const MASTER_OPTIONS_SUB_PAGE_KEYS = MASTER_OPTIONS_SUB_PAGES.map(
  (page) => page.key,
);

export const MASTER_ALL_SUB_PAGE_KEYS = [
  ...MASTER_SUB_PAGE_KEYS,
  ...MASTER_OPTIONS_SUB_PAGE_KEYS,
];

export const MASTER_OPTIONS_GROUP = {
  id: "options",
  label: "Options",
  pages: MASTER_OPTIONS_SUB_PAGES.map((page) => ({
    key: page.key,
    label: page.label,
  })),
};

export const REPORT_SUB_PAGES = [
  {
    key: "reports-collection",
    href: "/reports/collection",
    label: "Collection Engine",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-collection-vendor",
    href: "/reports/collection/vendor",
    label: "Vendor Collection",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-ageing",
    href: "/reports/ageing-report",
    label: "Ageing Report",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-customer-analysis",
    href: "/reports/customer-analysis",
    label: "Customer Analysis",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-expenses-analysis",
    href: "/reports/expenses-analysis",
    label: "Expenses Analysis",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-profit-analysis",
    href: "/reports/profit-analysis",
    label: "Profit Analysis",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-purchase-sale",
    href: "/reports/purchase-sale",
    label: "Purchase / Sale",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-sale-analysis",
    href: "/reports/analysis",
    label: "Sale Analysis",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-vendor-analysis",
    href: "/reports/vendor-analysis",
    label: "Vendor Analysis",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-ledger",
    href: "/reports/ledger",
    label: "Ledger",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-dispatch",
    href: "/reports/master-dispatch",
    label: "Dispatch",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-do-in-hand",
    href: "/reports/do-in-hand",
    label: "DO in Hand",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-investments",
    href: "/reports/investments",
    label: "Investments",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-invest-ledger",
    href: "/reports/investments/ledger",
    label: "Invest Ledger",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-quality",
    href: "/reports/product",
    label: "Quality Report",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-purchase",
    href: "/reports/purchase",
    label: "Purchase",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-sales-engine",
    href: "/reports/sales",
    label: "Sales Engine",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-sales-commission",
    href: "/reports/sales/commission",
    label: "Commission on Sales",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-transport-debit-note",
    href: "/reports/transport",
    label: "Transport Debit Note",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-transport-due",
    href: "/reports/transport/due",
    label: "Transport Due",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-transport-ledger",
    href: "/reports/transport/ledger",
    label: "Ledger",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-vessel",
    href: "/reports/vessel",
    label: "Vessel Report",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-vessel-supplied",
    href: "/reports/vessel/supplied",
    label: "Vessel Supplied",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-veg-payment",
    href: "/reports/veg",
    label: "Veg Payment",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-veg-discount",
    href: "/reports/veg/discount",
    label: "Veg Discount",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-veg-ledger",
    href: "/reports/veg/ledger",
    label: "Veg Ledger",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-bank-statement",
    href: "/reports/bank-statement",
    label: "Bank Statement",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "reports-bank-balances",
    href: "/reports/bank-balances",
    label: "Bank Balances",
    group: "Reports" as const,
    reportSubPage: true,
  },
  {
    key: "payments-discount",
    href: "/reports/bank/discount",
    label: "Discount",
    group: "Reports" as const,
    reportSubPage: true,
  },
] satisfies AppPage[];

export const REPORT_SUB_PAGE_KEYS = REPORT_SUB_PAGES.map((page) => page.key);

export type ReportAccessPage = { key: string; label: string };

export type ReportAccessGroup = {
  id: string;
  label: string;
  pages: ReportAccessPage[];
};

export type ReportAccessItem =
  | { kind: "group"; id: string; label: string; pages: ReportAccessPage[] }
  | { kind: "leaf"; key: string; label: string };

export const REPORT_ACCESS_GROUPS: ReportAccessGroup[] = [
  {
    id: "analysis",
    label: "Analysis",
    pages: [
      { key: "reports-ageing", label: "Ageing Report" },
      { key: "reports-customer-analysis", label: "Customer Analysis" },
      { key: "reports-expenses-analysis", label: "Expenses Analysis" },
      { key: "reports-profit-analysis", label: "Profit Analysis" },
      { key: "reports-purchase-sale", label: "Purchase / Sale" },
      { key: "reports-sale-analysis", label: "Sale Analysis" },
      { key: "reports-vendor-analysis", label: "Vendor Analysis" },
    ],
  },
  {
    id: "collection",
    label: "Collection",
    pages: [
      { key: "reports-collection", label: "Collection Engine" },
      { key: "reports-collection-vendor", label: "Vendor Collection" },
    ],
  },
  {
    id: "customer",
    label: "Customer",
    pages: [{ key: "reports-ledger", label: "Ledger" }],
  },
  {
    id: "investment",
    label: "Investment",
    pages: [
      { key: "reports-investments", label: "Investments" },
      { key: "reports-invest-ledger", label: "Invest Ledger" },
    ],
  },
  {
    id: "product",
    label: "Product",
    pages: [{ key: "reports-quality", label: "Quality Report" }],
  },
  {
    id: "sales",
    label: "Sales",
    pages: [
      { key: "reports-sales-engine", label: "Sales Engine" },
      { key: "reports-sales-commission", label: "Commission on Sales" },
    ],
  },
  {
    id: "transport",
    label: "Transport",
    pages: [
      { key: "reports-transport-debit-note", label: "Transport Debit Note" },
      { key: "reports-transport-due", label: "Transport Due" },
      { key: "reports-transport-ledger", label: "Ledger" },
    ],
  },
  {
    id: "vessel",
    label: "Vessel",
    pages: [
      { key: "reports-vessel", label: "Vessel Report" },
      { key: "reports-vessel-supplied", label: "Vessel Supplied" },
    ],
  },
  {
    id: "veg",
    label: "Veg",
    pages: [
      { key: "reports-veg-payment", label: "Veg Payment" },
      { key: "reports-veg-discount", label: "Veg Discount" },
      { key: "reports-veg-ledger", label: "Veg Ledger" },
    ],
  },
  {
    id: "bank",
    label: "Bank",
    pages: [
      { key: "reports-bank-balances", label: "Bank Balances" },
      { key: "reports-bank-statement", label: "Bank Statement" },
      { key: "payments-discount", label: "Discount" },
    ],
  },
];

export const REPORT_ACCESS_LEAVES: ReportAccessPage[] = [
  { key: "reports-dispatch", label: "Dispatch" },
  { key: "reports-do-in-hand", label: "DO in Hand" },
  { key: "reports-purchase", label: "Purchase" },
];

export const REPORT_ACCESS_ITEMS: ReportAccessItem[] = [
  ...REPORT_ACCESS_GROUPS.map(
    (group) =>
      ({
        kind: "group",
        id: group.id,
        label: group.label,
        pages: group.pages,
      }) satisfies ReportAccessItem,
  ),
  ...REPORT_ACCESS_LEAVES.map(
    (page) =>
      ({
        kind: "leaf",
        key: page.key,
        label: page.label,
      }) satisfies ReportAccessItem,
  ),
].sort((a, b) => {
  const labelA = a.kind === "group" ? a.label : a.label;
  const labelB = b.kind === "group" ? b.label : b.label;
  return labelA.localeCompare(labelB);
});

export function reportKeysForAccessItem(item: ReportAccessItem): string[] {
  return item.kind === "group" ? item.pages.map((page) => page.key) : [item.key];
}

export function reportKeysForAccessGroup(group: ReportAccessGroup): string[] {
  return group.pages.map((page) => page.key);
}

export const APP_PAGES: AppPage[] = [
  { key: "home", href: "/books", label: "Home", group: "Pages" },
  { key: "orders", href: "/orders", label: "Sale orders", group: "Pages" },
  { key: "purchase-orders", href: "/purchase-orders", label: "Purchase orders", group: "Pages" },
  ...DISPATCH_SUB_PAGES,
  ...UPDATE_SUB_PAGES,
  ...BANK_SUB_PAGES,
  { key: "bills", href: "/bills", label: "Approvals", group: "Pages" },
  { key: "corrections", href: "/corrections", label: "Correction", group: "Pages" },
  {
    key: "time-tracking",
    href: "/time-tracking",
    label: "Time Tracking",
    group: "Pages",
  },
  ...MASTER_SUB_PAGES,
  ...MASTER_OPTIONS_SUB_PAGES,
  { key: "options", href: "/options", label: "Options", group: "Pages", ownerOnly: true },
  ...REPORT_SUB_PAGES,
];

export const GRANTABLE_PAGES = APP_PAGES.filter((page) => !page.ownerOnly);

/** Top-level rows on the Team access page (nested sub-pages are grouped). */
export const TEAM_ACCESS_PAGES = GRANTABLE_PAGES.filter(
  (page) =>
    !page.updateSubPage &&
    !page.dispatchSubPage &&
    !page.bankSubPage &&
    !page.masterSubPage &&
    !page.masterOptionsSubPage &&
    !page.reportSubPage,
);

/** Flat Pages rows on the Team access form, in nav order. */
export const PAGES_TEAM_ACCESS_ORDER = [
  "home",
  "orders",
  "purchase-orders",
  "bills",
  "corrections",
  "time-tracking",
] as const;

export function orderedPagesTeamAccess(): AppPage[] {
  const pages = new Map(
    TEAM_ACCESS_PAGES.filter((page) => page.group === "Pages").map((page) => [
      page.key,
      page,
    ]),
  );
  return PAGES_TEAM_ACCESS_ORDER.map((key) => pages.get(key)).filter(
    (page): page is AppPage => page !== undefined,
  );
}

export const ALL_PAGE_KEYS = APP_PAGES.map((page) => page.key);

export function expandLegacyUpdatePageKeys(pageKeys: string[]): string[] {
  if (!pageKeys.includes(LEGACY_UPDATE_PAGE_KEY)) return pageKeys;
  const withoutLegacy = pageKeys.filter((key) => key !== LEGACY_UPDATE_PAGE_KEY);
  return [...new Set([...withoutLegacy, ...UPDATE_SUB_PAGE_KEYS])];
}

export function expandLegacyDispatchPageKeys(pageKeys: string[]): string[] {
  if (!pageKeys.includes(LEGACY_DISPATCH_PAGE_KEY)) return pageKeys;
  const withoutLegacy = pageKeys.filter(
    (key) => key !== LEGACY_DISPATCH_PAGE_KEY,
  );
  return [...new Set([...withoutLegacy, ...DISPATCH_SUB_PAGE_KEYS])];
}

export function expandLegacyBankPageKeys(pageKeys: string[]): string[] {
  if (!pageKeys.includes(LEGACY_BANK_PAGE_KEY)) return pageKeys;
  const withoutLegacy = pageKeys.filter((key) => key !== LEGACY_BANK_PAGE_KEY);
  return [
    ...new Set([...withoutLegacy, ...BANK_SUB_PAGE_KEYS, "payments-discount"]),
  ];
}

export function expandLegacyOptionsPageKeys(pageKeys: string[]): string[] {
  if (!pageKeys.includes(LEGACY_OPTIONS_PAGE_KEY)) return pageKeys;
  const withoutLegacy = pageKeys.filter(
    (key) => key !== LEGACY_OPTIONS_PAGE_KEY,
  );
  return [
    ...new Set([
      ...withoutLegacy,
      ...MASTER_OPTIONS_SUB_PAGE_KEYS,
      "options-indirect-expenses",
      "options-government-taxes",
    ]),
  ];
}

const LEGACY_OPTIONS_DOCUMENTS_KEY = "options-documents";

function expandLegacyDocumentPageKeys(pageKeys: string[]): string[] {
  if (!pageKeys.includes(LEGACY_OPTIONS_DOCUMENTS_KEY)) return pageKeys;
  const withoutLegacy = pageKeys.filter(
    (key) => key !== LEGACY_OPTIONS_DOCUMENTS_KEY,
  );
  return [...new Set([...withoutLegacy, "documents"])];
}

function expandLegacyTransportReportPageKeys(pageKeys: string[]): string[] {
  if (!pageKeys.includes("reports-transport-engine")) return pageKeys;
  if (pageKeys.includes("reports-transport-debit-note")) return pageKeys;
  return [...pageKeys, "reports-transport-debit-note"];
}

export function expandStaffPageKeys(pageKeys: string[]): string[] {
  return expandLegacyTransportReportPageKeys(
    expandLegacyDocumentPageKeys(
      expandLegacyOptionsPageKeys(
        expandLegacyBankPageKeys(
          expandLegacyUpdatePageKeys(expandLegacyDispatchPageKeys(pageKeys)),
        ),
      ),
    ),
  );
}

export function hasDocumentsAccess(pageKeys: string[] | "all"): boolean {
  if (pageKeys === "all") return true;
  const expanded = expandStaffPageKeys(pageKeys);
  if (expanded.includes("documents")) return true;
  return expanded.some(
    (key) =>
      DOCUMENT_GROUP_PAGE_KEY.test(key) || DOCUMENT_MEMBER_PAGE_KEY.test(key),
  );
}

export function hasYuraBooksAccess(pageKeys: string[] | "all"): boolean {
  if (pageKeys === "all") return true;
  const expanded = expandStaffPageKeys(pageKeys);
  return expanded.some(
    (key) =>
      key !== "documents" &&
      !DOCUMENT_GROUP_PAGE_KEY.test(key) &&
      !DOCUMENT_MEMBER_PAGE_KEY.test(key),
  );
}

const DOCUMENT_MENU_KINDS = ["companies", "individuals"] as const;

const DOCUMENT_GROUP_PAGE_KEY =
  /^documents-group-(companies|individuals)$/;
const DOCUMENT_MEMBER_PAGE_KEY =
  /^documents-(companies|individuals)-([a-z0-9]+(?:-[a-z0-9]+)*)$/;

export function documentGroupPageKey(kind: string): string {
  return `documents-group-${kind}`;
}

export function documentMemberPageKey(kind: string, slug: string): string {
  return `documents-${kind}-${slug}`;
}

export function isDocumentMenuPageKey(key: string): boolean {
  return DOCUMENT_GROUP_PAGE_KEY.test(key) || DOCUMENT_MEMBER_PAGE_KEY.test(key);
}

export function documentMenuKeysForGroups(
  groups: { kind: string; entities: { slug: string }[] }[],
): string[] {
  return groups.flatMap((group) => [
    documentGroupPageKey(group.kind),
    ...group.entities.map((entity) =>
      documentMemberPageKey(group.kind, entity.slug),
    ),
  ]);
}

export function hasDocumentKindAccess(
  pageKeys: string[] | "all",
  kind: string,
): boolean {
  if (pageKeys === "all") return true;
  if (!DOCUMENT_MENU_KINDS.includes(kind as (typeof DOCUMENT_MENU_KINDS)[number])) {
    return false;
  }
  const expanded = expandStaffPageKeys(pageKeys);
  if (expanded.includes("documents")) return true;
  if (expanded.includes(documentGroupPageKey(kind))) return true;
  const prefix = `documents-${kind}-`;
  return expanded.some((key) => key.startsWith(prefix));
}

function documentMemberFromPath(
  pathname: string,
): { kind: string; slug: string } | null {
  const match = canonicalPath(pathname).match(
    /^\/documents\/(companies|individuals)\/([a-z0-9]+(?:-[a-z0-9]+)*)$/,
  );
  if (!match) return null;
  return { kind: match[1], slug: match[2] };
}

function canAccessDocumentMemberPath(
  pageKeys: string[],
  pathname: string,
): boolean {
  const member = documentMemberFromPath(pathname);
  if (!member) return false;
  const expanded = expandStaffPageKeys(pageKeys);
  if (expanded.includes("documents")) return true;
  if (expanded.includes(documentGroupPageKey(member.kind))) return true;
  return expanded.includes(documentMemberPageKey(member.kind, member.slug));
}

function firstDocumentMemberHref(pageKeys: string[]): string | null {
  for (const key of pageKeys) {
    const match = key.match(DOCUMENT_MEMBER_PAGE_KEY);
    if (!match) continue;
    return `/documents/${match[1]}/${match[2]}`;
  }
  return null;
}

export function staffHasPageKey(pageKeys: string[], pageKey: string): boolean {
  return expandStaffPageKeys(pageKeys).includes(pageKey);
}

/** True when this person can already open that Team-access page. */
export function staffCanOpenPageKey(
  pageKeys: string[] | "all",
  pageKey: string,
): boolean {
  if (pageKeys === "all") return true;
  const member = pageKey.match(DOCUMENT_MEMBER_PAGE_KEY);
  if (member) {
    return canAccessPath(pageKeys, `/documents/${member[1]}/${member[2]}`);
  }
  if (DOCUMENT_GROUP_PAGE_KEY.test(pageKey)) {
    return hasDocumentKindAccess(
      pageKeys,
      pageKey.slice("documents-group-".length),
    );
  }
  const page = APP_PAGES.find((item) => item.key === pageKey);
  if (!page || page.ownerOnly) return false;
  return canAccessPath(pageKeys, page.href);
}

export function hasAnyUpdatePageAccess(pageKeys: string[]): boolean {
  const expanded = expandLegacyUpdatePageKeys(pageKeys);
  return UPDATE_SUB_PAGE_KEYS.some((key) => expanded.includes(key));
}

export function hasAnyDispatchPageAccess(pageKeys: string[]): boolean {
  const expanded = expandLegacyDispatchPageKeys(pageKeys);
  return DISPATCH_SUB_PAGE_KEYS.some((key) => expanded.includes(key));
}

export function hasAnyBankPageAccess(pageKeys: string[]): boolean {
  const expanded = expandLegacyBankPageKeys(pageKeys);
  return BANK_SUB_PAGE_KEYS.some((key) => expanded.includes(key));
}

const OWNER_ONLY_OPTIONS_PATHS = ["/options/team", "/options/owners"] as const;

function isOwnerOnlyOptionsPath(pathname: string): boolean {
  const path = canonicalPath(pathname);
  return OWNER_ONLY_OPTIONS_PATHS.some(
    (href) => path === href || path.startsWith(`${href}/`),
  );
}

function masterOptionsSubPageKeyForPath(pathname: string): string | null {
  const path = canonicalPath(pathname);
  const matches = MASTER_OPTIONS_SUB_PAGES.filter((page) =>
    pathMatchesHref(path, page.href),
  ).sort((a, b) => b.href.length - a.href.length);
  return matches[0]?.key ?? null;
}

function isMasterBankOptionsPath(pathname: string): boolean {
  const path = canonicalPath(pathname);
  return MASTER_BANK_SUB_PAGES.some(
    (page) => page.href.startsWith("/options/") && pathMatchesHref(path, page.href),
  );
}

function canAccessMasterOptionsPath(pageKeys: string[], pathname: string): boolean {
  if (isOwnerOnlyOptionsPath(pathname)) return false;
  if (isMasterBankOptionsPath(pathname)) return false;
  const path = canonicalPath(pathname);
  const expanded = expandStaffPageKeys(pageKeys);
  const subKey = masterOptionsSubPageKeyForPath(pathname);
  if (subKey) return expanded.includes(subKey);
  if (path === "/options" || path.startsWith("/options/")) {
    return MASTER_OPTIONS_SUB_PAGE_KEYS.some((key) => expanded.includes(key));
  }
  return false;
}

function dispatchSubPageKeyForPath(pathname: string): string | null {
  const path = canonicalPath(pathname);
  if (
    path === "/dispatches/reconciliation" ||
    path.startsWith("/dispatches/reconciliation/")
  ) {
    return "dispatches-reconciliation";
  }
  if (path === "/dispatches" || path.startsWith("/dispatches/")) {
    return "dispatches-complete";
  }
  return null;
}

function canAccessDispatchPath(pageKeys: string[], pathname: string): boolean {
  const expanded = expandLegacyDispatchPageKeys(pageKeys);
  const subKey = dispatchSubPageKeyForPath(pathname);
  if (subKey) return expanded.includes(subKey);
  return false;
}

function updateSubPageKeyForPath(pathname: string): string | null {
  const path = canonicalPath(pathname);
  for (const page of UPDATE_SUB_PAGES) {
    if (path === page.href || path.startsWith(`${page.href}/`)) {
      return page.key;
    }
  }
  return null;
}

function canAccessUpdatePath(pageKeys: string[], pathname: string): boolean {
  const path = canonicalPath(pathname);
  const expanded = expandLegacyUpdatePageKeys(pageKeys);
  const subKey = updateSubPageKeyForPath(path);
  if (subKey) {
    if (expanded.includes(subKey)) return true;
    if (
      subKey === "update-transport" &&
      (pageKeys.includes("reports-transport-engine") ||
        pageKeys.includes("reports-transport-debit-note"))
    ) {
      return true;
    }
    return false;
  }
  if (path === "/update" || path.startsWith("/update/")) {
    return hasAnyUpdatePageAccess(pageKeys);
  }
  return false;
}

function bankSubPageKeyForPath(pathname: string): string | null {
  const path = canonicalPath(pathname);
  if (
    path === "/payments/transaction" ||
    path.startsWith("/payments/transaction/")
  ) {
    return "bank-transfer";
  }
  if (path === "/payments/discount" || path.startsWith("/payments/discount/")) {
    return "payments-discount";
  }
  if (
    path === "/payments/book-expenses" ||
    path.startsWith("/payments/book-expenses/")
  ) {
    return "book-expenses";
  }
  if (path === "/payments/taxes" || path.startsWith("/payments/taxes/")) {
    return "taxes";
  }
  if (
    path === "/payments/txn-saving" ||
    path.startsWith("/payments/txn-saving/")
  ) {
    return "txn-saving-account";
  }
  if (
    path === "/payments/unallocated-receipt" ||
    path.startsWith("/payments/unallocated-receipt/")
  ) {
    return "unallocated-receipt";
  }
  if (path === "/payments" || path.startsWith("/payments/")) {
    return "payments-transactions";
  }
  return null;
}

function canAccessBankPath(pageKeys: string[], pathname: string): boolean {
  const expanded = expandLegacyBankPageKeys(pageKeys);
  const subKey = bankSubPageKeyForPath(pathname);
  if (subKey) return expanded.includes(subKey);
  return false;
}

const PATH_ALIASES: { from: string; to: string; exact?: boolean }[] = [
  { from: "/staff", to: "/options" },
  { from: "/reports/quality-report", to: "/reports/product" },
  { from: "/reports/sales-engine", to: "/reports/sales" },
  { from: "/reports/vessel-report", to: "/reports/vessel" },
  { from: "/reports/transport-engine", to: "/reports/transport" },
];

function canonicalPath(pathname: string): string {
  const aliases = [...PATH_ALIASES].sort((a, b) => b.from.length - a.from.length);
  for (const { from, to, exact } of aliases) {
    if (exact) {
      if (pathname === from) return to;
      continue;
    }
    if (pathname === from || pathname.startsWith(`${from}/`)) {
      return `${to}${pathname.slice(from.length)}`;
    }
  }
  return pathname;
}

function pathMatchesHref(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function pageForPath(pathname: string): AppPage | null {
  const path = canonicalPath(pathname);
  const matches = APP_PAGES.filter((page) => pathMatchesHref(path, page.href)).sort(
    (a, b) => b.href.length - a.href.length,
  );
  return matches[0] ?? null;
}

export function isReportPath(pathname: string): boolean {
  const path = canonicalPath(pathname);
  return path === "/reports" || path.startsWith("/reports/");
}

export function hasAnyReportAccess(pageKeys: string[]): boolean {
  if (pageKeys.includes("reports-transport-engine")) return true;
  return REPORT_SUB_PAGE_KEYS.some((key) => pageKeys.includes(key));
}

export function canAccessPath(pageKeys: string[] | "all", pathname: string): boolean {
  if (pageKeys === "all") return true;
  const path = canonicalPath(pathname);
  if (path === "/reports") return hasAnyReportAccess(pageKeys);
  if (canAccessDispatchPath(pageKeys, pathname)) return true;
  if (canAccessUpdatePath(pageKeys, pathname)) return true;
  if (bankSubPageKeyForPath(path)) return canAccessBankPath(pageKeys, path);
  if (canAccessMasterOptionsPath(pageKeys, pathname)) return true;
  if (documentMemberFromPath(path)) {
    return canAccessDocumentMemberPath(pageKeys, path);
  }
  const page = pageForPath(path);
  if (!page || page.ownerOnly) return false;
  return expandStaffPageKeys(pageKeys).includes(page.key);
}

export function firstAllowedPath(pageKeys: string[] | "all"): string {
  if (pageKeys === "all") return "/books";
  const expanded = expandStaffPageKeys(pageKeys);
  const granted = GRANTABLE_PAGES.filter((item) => expanded.includes(item.key));
  const preferred = granted.find((item) => item.key !== "bills");
  return (
    preferred?.href ??
    granted[0]?.href ??
    firstDocumentMemberHref(expanded) ??
    "/login"
  );
}

export const PAGE_GROUPS: PageGroup[] = ["Pages", "Reports"];
