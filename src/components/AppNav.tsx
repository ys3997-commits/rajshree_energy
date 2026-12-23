"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { hasFullPower } from "@/lib/auth/fullPower";
import type { Access } from "@/lib/auth/types";
import { canAccessPath, hasAnyBankPageAccess, hasAnyDispatchPageAccess, hasAnyUpdatePageAccess } from "@/lib/auth/pages";
import { BrandMark } from "@/components/BrandMark";
import { LockedLink } from "@/components/LockedLink";
import { LogoutButton } from "@/components/LogoutButton";
import {
  MASTER_OPTION_CATEGORIES,
  optionsHref,
} from "@/app/(dashboard)/options/optionsCategories";
import {
  documentHref,
  type DocumentGroup,
} from "@/app/(dashboard)/documents/documentEntities";

type NavLeaf = { href: string; label: string };

export type BankAccountNavItem = { id: string; accountName: string };

const leadingLinks = [{ href: "/", label: "Home" }];

const ordersLinks: NavLeaf[] = [
  { href: "/purchase-orders", label: "Purchase orders" },
  { href: "/orders", label: "Sale orders" },
];

const bankLinks: NavLeaf[] = [
  { href: "/payments", label: "Debtors & Creditors Transactions" },
  { href: "/payments/transaction", label: "Current–Current Transfer" },
  { href: "/payments/txn-saving", label: "Current–Savings Transfer" },
  { href: "/payments/unallocated-receipt", label: "Unallocated Receipt A/c" },
  { href: "/payments/book-expenses", label: "Expenses" },
  { href: "/payments/taxes", label: "Taxes" },
];

const optionsLinks: NavLeaf[] = MASTER_OPTION_CATEGORIES.map((category) => ({
  href: optionsHref(category.id),
  label: category.label,
}));

const dispatchLinks: NavLeaf[] = [
  { href: "/dispatches", label: "Complete Dispatch" },
  { href: "/dispatches/reconciliation", label: "Reconciliation" },
];

const links = [
  { href: "/bills", label: "Approvals" },
];

const mastersBankLinks: NavLeaf[] = [
  { href: "/bank-accounts", label: "Create Bank Account" },
  { href: "/bank-accounts/types", label: "Type of Bank Account" },
  { href: optionsHref("indirectExpenses"), label: "Indirect Expenses" },
  { href: optionsHref("governmentTaxes"), label: "Government Taxes" },
];

const mastersLinks: (NavLeaf | { label: string; children: NavLeaf[] })[] = [
  {
    label: "Bank",
    children: mastersBankLinks,
  },
  { href: "/customers", label: "Customers" },
  { href: "/documents", label: "Documents" },
  {
    label: "Options",
    children: optionsLinks,
  },
  {
    href: "/investments",
    label: "Investment",
  },
  { href: "/qualities", label: "Qualities" },
  { href: "/transporters", label: "Transporters" },
  { href: "/veg", label: "Veg" },
  { href: "/vessels", label: "Vessels" },
];

type MastersGroup = { label: string; children: NavLeaf[] };

function isMastersGroup(
  item: NavLeaf | MastersGroup,
): item is MastersGroup {
  return "children" in item;
}

function documentsNavGroups(groups: DocumentGroup[]): MastersGroup[] {
  return groups
    .filter((group) => group.entities.length > 0)
    .map((group) => ({
      label: group.label,
      children: group.entities.map((item) => ({
        href: documentHref(item),
        label: item.label,
      })),
    }));
}

type ReportLeaf = NavLeaf;
type ReportGroup = { label: string; children: ReportNode[] };
type ReportNode = ReportLeaf | ReportGroup;
type ReportItem = ReportNode;

function isReportGroup(item: ReportNode): item is ReportGroup {
  return "children" in item;
}

function reportGroupLeaves(group: ReportGroup): ReportLeaf[] {
  const leaves: ReportLeaf[] = [];
  for (const child of group.children) {
    if (isReportGroup(child)) {
      leaves.push(...reportGroupLeaves(child));
      continue;
    }
    leaves.push(child);
  }
  return leaves;
}

/** Sorted alphabetically by label. Bank group is appended with live account links. */
const staticReportLinks: ReportItem[] = [
  {
    label: "Collection",
    children: [
      { href: "/reports/collection", label: "Collection Engine" },
      { href: "/reports/collection/vendor", label: "Vendor Collection" },
    ],
  },
  {
    label: "Analysis",
    children: [
      { href: "/reports/ageing-report", label: "Ageing Report" },
      { href: "/reports/customer-analysis", label: "Customer Analysis" },
      { href: "/reports/expenses-analysis", label: "Expenses Analysis" },
      { href: "/reports/profit-analysis", label: "Profit Analysis" },
      { href: "/reports/purchase-sale", label: "Purchase / Sale" },
      { href: "/reports/analysis", label: "Sale Analysis" },
      { href: "/reports/vendor-analysis", label: "Vendor Analysis" },
    ],
  },
  {
    label: "Customer",
    children: [
      { href: "/reports/ledger", label: "Ledger" },
    ],
  },
  { href: "/reports/master-dispatch", label: "Dispatch" },
  { href: "/reports/do-in-hand", label: "DO in Hand" },
  {
    label: "Investment",
    children: [
      { href: "/reports/investments", label: "Investments" },
      { href: "/reports/investments/ledger", label: "Invest Ledger" },
    ],
  },
  {
    label: "Product",
    children: [
      { href: "/reports/product", label: "Quality Report" },
    ],
  },
  { href: "/reports/purchase", label: "Purchase" },
  {
    label: "Sales",
    children: [
      { href: "/reports/sales", label: "Sales Engine" },
      { href: "/reports/sales/commission", label: "Commission on Sales" },
    ],
  },
  {
    label: "Transport",
    children: [
      { href: "/reports/transport", label: "Transport Debit Note" },
      { href: "/reports/transport/due", label: "Transport Due" },
      { href: "/reports/transport/ledger", label: "Ledger" },
    ],
  },
  {
    label: "Veg",
    children: [
      { href: "/reports/veg", label: "Veg Payment" },
      { href: "/reports/veg/discount", label: "Veg Discount" },
      { href: "/reports/veg/ledger", label: "Veg Ledger" },
    ],
  },
  {
    label: "Vessel",
    children: [
      { href: "/reports/vessel", label: "Vessel Report" },
      { href: "/reports/vessel/supplied", label: "Vessel Supplied" },
    ],
  },
];

function buildReportLinks(bankAccounts: BankAccountNavItem[]): ReportItem[] {
  const bankStatementChildren: ReportLeaf[] = [...bankAccounts]
    .sort((a, b) => a.accountName.localeCompare(b.accountName))
    .map((account) => ({
      href: `/reports/bank-statement/${account.id}`,
      label: account.accountName,
    }));

  return [
    ...staticReportLinks,
    {
      label: "Bank",
      children: [
        { href: "/reports/bank-balances", label: "Bank Balances" },
        { href: "/reports/bank/discount", label: "Discount" },
        {
          label: "Bank Statement",
          children: bankStatementChildren,
        },
      ],
    },
  ].sort((a, b) => a.label.localeCompare(b.label));
}

const updateLinks: ReportLeaf[] = [
  { href: "/update/purchase", label: "Purchases" },
  { href: "/update/sale", label: "Sales" },
  { href: "/update/transport", label: "Transport" },
  { href: "/update/tally", label: "Tally Entry" },
  { href: "/update/tally-date", label: "Tally Entry Date" },
];

function isActivePath(pathname: string, href: string, exact = false) {
  if (href === "/") return pathname === "/";
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function isGroupActive(pathname: string, group: ReportGroup) {
  return reportGroupLeaves(group).some((child) =>
    isActivePath(pathname, child.href, needsExactChildMatch(group, child.href)),
  );
}

function isSubmenuPathOpen(
  openSubmenuPath: string | null,
  path: string,
): boolean {
  return (
    openSubmenuPath === path ||
    (openSubmenuPath?.startsWith(`${path}/`) ?? false)
  );
}

function needsExactChildMatch(group: ReportGroup, href: string) {
  const leaves = reportGroupLeaves(group);
  return leaves.some(
    (other) => other.href !== href && other.href.startsWith(`${href}/`),
  );
}

function renderReportSubmenuNodes(
  nodes: ReportNode[],
  pathname: string,
  parentGroup: ReportGroup,
  parentPath: string,
  menuId: string,
  openSubmenuPath: string | null,
  setOpenSubmenuPath: (path: string | null) => void,
  allowed: (href: string) => boolean,
  onNavigate: () => void,
) {
  return nodes.map((node) => {
    if (isReportGroup(node)) {
      const nestedPath = `${parentPath}/${node.label}`;
      const nestedOpen = openSubmenuPath === nestedPath;
      const nestedActive = isGroupActive(pathname, node);
      const nestedMenuId = `${menuId}-${node.label.toLowerCase().replace(/\s+/g, "-")}`;
      return (
        <div
          key={nestedPath}
          className={`nav-submenu nav-submenu-nested-flyout${nestedOpen ? " open" : ""}${nestedActive ? " active" : ""}`}
        >
          <button
            type="button"
            className={`nav-submenu-trigger${nestedActive ? " active" : ""}`}
            aria-expanded={nestedOpen}
            aria-controls={nestedMenuId}
            aria-haspopup="menu"
            onClick={() =>
              setOpenSubmenuPath(openSubmenuPath === nestedPath ? parentPath : nestedPath)
            }
            onMouseEnter={() => setOpenSubmenuPath(nestedPath)}
          >
            {node.label}
            <span className="nav-submenu-caret" aria-hidden="true" />
          </button>
          <div
            id={nestedMenuId}
            className="nav-submenu-menu"
            role="menu"
            hidden={!nestedOpen}
            onMouseEnter={() => setOpenSubmenuPath(nestedPath)}
          >
            {renderReportSubmenuNodes(
              node.children,
              pathname,
              node,
              nestedPath,
              nestedMenuId,
              openSubmenuPath,
              setOpenSubmenuPath,
              allowed,
              onNavigate,
            )}
          </div>
        </div>
      );
    }

    const active = isActivePath(
      pathname,
      node.href,
      needsExactChildMatch(parentGroup, node.href),
    );
    return (
      <LockedLink
        key={node.href}
        href={node.href}
        allowed={allowed(node.href)}
        role="menuitem"
        className={active ? "active" : undefined}
        onClick={onNavigate}
        onMouseEnter={() => setOpenSubmenuPath(parentPath)}
      >
        {node.label}
      </LockedLink>
    );
  });
}

function isMastersGroupActive(pathname: string, group: MastersGroup) {
  return group.children.some((child) =>
    isMastersChildActive(pathname, group, child.href),
  );
}

function isMastersChildActive(
  pathname: string,
  group: MastersGroup,
  href: string,
) {
  const needsExact = group.children.some(
    (other) => other.href !== href && other.href.startsWith(`${href}/`),
  );
  return isActivePath(pathname, href, needsExact);
}

function isMastersActive(pathname: string) {
  if (isOptionsActive(pathname)) return true;
  return mastersLinks.some((item) => {
    if (isMastersGroup(item)) return isMastersGroupActive(pathname, item);
    if (item.href === "/documents") return pathname === "/documents";
    return isActivePath(pathname, item.href);
  });
}

function isOrdersActive(pathname: string) {
  return ordersLinks.some((item) => isActivePath(pathname, item.href));
}

function isBankActive(pathname: string) {
  return (
    pathname === "/payments" ||
    pathname.startsWith("/payments/") ||
    pathname.startsWith("/payments?")
  );
}

function isDispatchLinkActive(pathname: string, href: string) {
  if (href === "/dispatches") return pathname === "/dispatches";
  return isActivePath(pathname, href);
}

function isOptionsActive(pathname: string) {
  if (isUsersActive(pathname)) return false;
  return pathname === "/options" || pathname.startsWith("/options/");
}

function isUsersActive(pathname: string) {
  return (
    pathname === "/options/team" ||
    pathname.startsWith("/options/team/") ||
    pathname === "/options/owners" ||
    pathname.startsWith("/options/owners/")
  );
}

function isDocumentsActive(pathname: string) {
  return pathname.startsWith("/documents/");
}

export function AppNav({
  access,
  documentGroups,
  bankAccounts = [],
  pendingCorrections = 0,
}: {
  access: Exclude<Access, { kind: "none" }>;
  documentGroups: DocumentGroup[];
  bankAccounts?: BankAccountNavItem[];
  pendingCorrections?: number;
}) {
  const pathname = usePathname();
  const documentsLinks = documentsNavGroups(documentGroups);
  const reportLinks = buildReportLinks(bankAccounts);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [updateOpen, setUpdateOpen] = useState(false);
  const [dispatchOpen, setDispatchOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [mastersOpen, setMastersOpen] = useState(false);
  const [documentsOpen, setDocumentsOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [openSubmenuPath, setOpenSubmenuPath] = useState<string | null>(null);
  const [openMastersSubmenu, setOpenMastersSubmenu] = useState<string | null>(
    null,
  );
  const [openDocumentsSubmenu, setOpenDocumentsSubmenu] = useState<
    string | null
  >(null);
  const reportMenuId = useId();
  const updateMenuId = useId();
  const dispatchMenuId = useId();
  const ordersMenuId = useId();
  const mastersMenuId = useId();
  const documentsMenuId = useId();
  const toolsMenuId = useId();
  const reportRef = useRef<HTMLDivElement>(null);
  const updateRef = useRef<HTMLDivElement>(null);
  const dispatchRef = useRef<HTMLDivElement>(null);
  const ordersRef = useRef<HTMLDivElement>(null);
  const mastersRef = useRef<HTMLDivElement>(null);
  const documentsRef = useRef<HTMLDivElement>(null);
  const toolsRef = useRef<HTMLDivElement>(null);
  const reportActive =
    pathname === "/reports" || pathname.startsWith("/reports/");
  const updateActive =
    pathname === "/update" || pathname.startsWith("/update/");
  const dispatchActive =
    pathname === "/dispatches" || pathname.startsWith("/dispatches/");
  const ordersActive = isOrdersActive(pathname);
  const bankActive = isBankActive(pathname);
  const mastersActive = isMastersActive(pathname);
  const usersActive = isUsersActive(pathname);
  const documentsActive = isDocumentsActive(pathname);
  const allowed = (href: string) =>
    canAccessPath(hasFullPower(access) ? "all" : access.pageKeys, href);
  const fullPower = hasFullPower(access);
  const showUpdateNav =
    fullPower ||
    access.pageKeys === "all" ||
    hasAnyUpdatePageAccess(access.pageKeys);
  const showDispatchNav =
    fullPower ||
    access.pageKeys === "all" ||
    hasAnyDispatchPageAccess(access.pageKeys);
  const showBankNav =
    fullPower ||
    access.pageKeys === "all" ||
    hasAnyBankPageAccess(access.pageKeys);
  const showTeamNav = fullPower;

  useEffect(() => {
    setMobileNavOpen(false);
    setReportOpen(false);
    setUpdateOpen(false);
    setDispatchOpen(false);
    setOrdersOpen(false);
    setMastersOpen(false);
    setDocumentsOpen(false);
    setToolsOpen(false);
    setOpenSubmenuPath(null);
    setOpenMastersSubmenu(null);
    setOpenDocumentsSubmenu(null);
  }, [pathname]);

  useEffect(() => {
    if (!mobileNavOpen) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileNavOpen(false);
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileNavOpen]);

  useEffect(() => {
    if (!updateOpen) return;

    function onPointerDown(event: MouseEvent) {
      if (
        updateRef.current &&
        !updateRef.current.contains(event.target as Node)
      ) {
        setUpdateOpen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setUpdateOpen(false);
      }
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [updateOpen]);

  useEffect(() => {
    if (!dispatchOpen) return;

    function onPointerDown(event: MouseEvent) {
      if (
        dispatchRef.current &&
        !dispatchRef.current.contains(event.target as Node)
      ) {
        setDispatchOpen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setDispatchOpen(false);
      }
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [dispatchOpen]);

  useEffect(() => {
    if (!ordersOpen) return;

    function onPointerDown(event: MouseEvent) {
      if (
        ordersRef.current &&
        !ordersRef.current.contains(event.target as Node)
      ) {
        setOrdersOpen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOrdersOpen(false);
      }
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [ordersOpen]);

  useEffect(() => {
    if (!mastersOpen) return;

    function onPointerDown(event: MouseEvent) {
      if (
        mastersRef.current &&
        !mastersRef.current.contains(event.target as Node)
      ) {
        setMastersOpen(false);
        setOpenMastersSubmenu(null);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (openMastersSubmenu) {
          setOpenMastersSubmenu(null);
          return;
        }
        setMastersOpen(false);
      }
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [mastersOpen, openMastersSubmenu]);

  useEffect(() => {
    if (!reportOpen) return;

    function onPointerDown(event: MouseEvent) {
      if (
        reportRef.current &&
        !reportRef.current.contains(event.target as Node)
      ) {
        setReportOpen(false);
        setOpenSubmenuPath(null);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (openSubmenuPath) {
          const slash = openSubmenuPath.lastIndexOf("/");
          setOpenSubmenuPath(
            slash === -1 ? null : openSubmenuPath.slice(0, slash),
          );
          return;
        }
        setReportOpen(false);
      }
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [reportOpen, openSubmenuPath]);

  useEffect(() => {
    if (!documentsOpen) return;

    function onPointerDown(event: MouseEvent) {
      if (
        documentsRef.current &&
        !documentsRef.current.contains(event.target as Node)
      ) {
        setDocumentsOpen(false);
        setOpenDocumentsSubmenu(null);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (openDocumentsSubmenu) {
          setOpenDocumentsSubmenu(null);
          return;
        }
        setDocumentsOpen(false);
      }
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [documentsOpen, openDocumentsSubmenu]);

  useEffect(() => {
    if (!toolsOpen) return;

    function onPointerDown(event: MouseEvent) {
      if (
        toolsRef.current &&
        !toolsRef.current.contains(event.target as Node)
      ) {
        setToolsOpen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setToolsOpen(false);
      }
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [toolsOpen]);

  const bankHref =
    bankLinks.find((item) => allowed(item.href))?.href ?? "/payments";
  const linksAfterBank = links;
  const toolsActive =
    pathname === "/corrections" ||
    pathname.startsWith("/corrections/") ||
    pathname === "/time-tracking" ||
    pathname.startsWith("/time-tracking/") ||
    usersActive;
  const toolsLinks: NavLeaf[] = [
    { href: "/corrections", label: "Correction" },
    { href: "/time-tracking", label: "Time Tracking" },
    ...(showTeamNav ? [{ href: "/options/team", label: "Team Members" }] : []),
  ];

  return (
    <header className={`app-header${mobileNavOpen ? " nav-open" : ""}`}>
      <div className="app-header-inner">
        <button
          type="button"
          className="app-nav-toggle"
          aria-expanded={mobileNavOpen}
          aria-controls="app-nav"
          onClick={() => setMobileNavOpen((open) => !open)}
        >
          <span className="sr-only">
            {mobileNavOpen ? "Close menu" : "Open menu"}
          </span>
          <span className="app-nav-toggle-icon" aria-hidden="true" />
        </button>
        <Link href="/" className="brand" aria-label="Yura Books home">
          <BrandMark />
          <span className="brand-wordmark">
            Yura <span>Books</span>
          </span>
        </Link>
        <nav
          id="app-nav"
          className={`app-nav${mobileNavOpen ? " is-open" : ""}`}
        >
            <div className="nav-cluster" aria-label="Operations">
            {leadingLinks.map((link) => {
              const active = isActivePath(pathname, link.href);
              return (
                <LockedLink
                  key={link.href}
                  href={link.href}
                  allowed={allowed(link.href)}
                  className={active ? "active" : undefined}
                >
                  {link.label}
                </LockedLink>
              );
            })}

            <div
              className={`nav-dropdown${ordersOpen ? " open" : ""}${ordersActive ? " active" : ""}`}
              ref={ordersRef}
            >
              <button
                type="button"
                className={`nav-dropdown-trigger${ordersActive ? " active" : ""}`}
                aria-expanded={ordersOpen}
                aria-controls={ordersMenuId}
                aria-haspopup="menu"
                onClick={() => setOrdersOpen((open) => !open)}
              >
                Orders
                <span className="nav-dropdown-caret" aria-hidden="true" />
              </button>
              <div
                id={ordersMenuId}
                className="nav-dropdown-menu"
                role="menu"
                hidden={!ordersOpen}
              >
                {ordersLinks.map((item) => {
                  const active = isActivePath(pathname, item.href);
                  return (
                    <LockedLink
                      key={item.href}
                      href={item.href}
                      allowed={allowed(item.href)}
                      role="menuitem"
                      className={active ? "active" : undefined}
                      onClick={() => setOrdersOpen(false)}
                    >
                      {item.label}
                    </LockedLink>
                  );
                })}
              </div>
            </div>

            {showDispatchNav && (
            <div
              className={`nav-dropdown${dispatchOpen ? " open" : ""}${dispatchActive ? " active" : ""}`}
              ref={dispatchRef}
            >
              <button
                type="button"
                className={`nav-dropdown-trigger${dispatchActive ? " active" : ""}`}
                aria-expanded={dispatchOpen}
                aria-controls={dispatchMenuId}
                aria-haspopup="menu"
                onClick={() => setDispatchOpen((open) => !open)}
              >
                Dispatch
                <span className="nav-dropdown-caret" aria-hidden="true" />
              </button>
              <div
                id={dispatchMenuId}
                className="nav-dropdown-menu"
                role="menu"
                hidden={!dispatchOpen}
              >
                {dispatchLinks.map((item) => {
                  const active = isDispatchLinkActive(pathname, item.href);
                  return (
                    <LockedLink
                      key={item.href}
                      href={item.href}
                      allowed={allowed(item.href)}
                      role="menuitem"
                      className={active ? "active" : undefined}
                      onClick={() => setDispatchOpen(false)}
                    >
                      {item.label}
                    </LockedLink>
                  );
                })}
              </div>
            </div>
            )}

            {showUpdateNav && (
            <div
              className={`nav-dropdown${updateOpen ? " open" : ""}${updateActive ? " active" : ""}`}
              ref={updateRef}
            >
              <button
                type="button"
                className={`nav-dropdown-trigger${updateActive ? " active" : ""}`}
                aria-expanded={updateOpen}
                aria-controls={updateMenuId}
                aria-haspopup="menu"
                onClick={() => setUpdateOpen((open) => !open)}
              >
                Update
                <span className="nav-dropdown-caret" aria-hidden="true" />
              </button>
              <div
                id={updateMenuId}
                className="nav-dropdown-menu"
                role="menu"
                hidden={!updateOpen}
              >
                {updateLinks.map((item) => {
                  const active = isActivePath(pathname, item.href);
                  return (
                    <LockedLink
                      key={item.href}
                      href={item.href}
                      allowed={allowed(item.href)}
                      role="menuitem"
                      className={active ? "active" : undefined}
                      onClick={() => setUpdateOpen(false)}
                    >
                      {item.label}
                    </LockedLink>
                  );
                })}
              </div>
            </div>
            )}
            </div>

            <span className="nav-divider" aria-hidden="true" />

            <div className="nav-cluster" aria-label="Finance">
            {showBankNav && (
              <LockedLink
                href={bankHref}
                allowed={allowed(bankHref)}
                className={bankActive ? "active" : undefined}
              >
                Bank
              </LockedLink>
            )}

            {linksAfterBank.map((link) => {
              const active = isActivePath(pathname, link.href);
              return (
                <LockedLink
                  key={link.href}
                  href={link.href}
                  allowed={allowed(link.href)}
                  className={active ? "active" : undefined}
                >
                  {link.label}
                </LockedLink>
              );
            })}
            </div>

            <span className="nav-divider" aria-hidden="true" />

            <div className="nav-cluster" aria-label="Reference">
            <div
              className={`nav-dropdown${mastersOpen ? " open" : ""}${mastersActive ? " active" : ""}`}
              ref={mastersRef}
            >
              <button
                type="button"
                className={`nav-dropdown-trigger${mastersActive ? " active" : ""}`}
                aria-expanded={mastersOpen}
                aria-controls={mastersMenuId}
                aria-haspopup="menu"
                onClick={() => setMastersOpen((open) => !open)}
              >
                Masters
                <span className="nav-dropdown-caret" aria-hidden="true" />
              </button>
              <div
                id={mastersMenuId}
                className="nav-dropdown-menu"
                role="menu"
                hidden={!mastersOpen}
              >
                {mastersLinks.map((item) => {
                  if (isMastersGroup(item)) {
                    const submenuOpen = openMastersSubmenu === item.label;
                    const groupActive = isMastersGroupActive(pathname, item);
                    const submenuId = `${mastersMenuId}-${item.label.toLowerCase()}`;
                    return (
                      <div
                        key={item.label}
                        className={`nav-submenu${submenuOpen ? " open" : ""}${groupActive ? " active" : ""}`}
                      >
                        <button
                          type="button"
                          className={`nav-submenu-trigger${groupActive ? " active" : ""}`}
                          aria-expanded={submenuOpen}
                          aria-controls={submenuId}
                          aria-haspopup="menu"
                          onClick={() =>
                            setOpenMastersSubmenu((current) =>
                              current === item.label ? null : item.label,
                            )
                          }
                          onMouseEnter={() => setOpenMastersSubmenu(item.label)}
                        >
                          {item.label}
                          <span className="nav-submenu-caret" aria-hidden="true" />
                        </button>
                        <div
                          id={submenuId}
                          className="nav-submenu-menu"
                          role="menu"
                          hidden={!submenuOpen}
                          onMouseEnter={() => setOpenMastersSubmenu(item.label)}
                        >
                          {item.children.map((child) => {
                            const active = isMastersChildActive(
                              pathname,
                              item,
                              child.href,
                            );
                            return (
                              <LockedLink
                                key={child.href}
                                href={child.href}
                                allowed={allowed(child.href)}
                                role="menuitem"
                                className={active ? "active" : undefined}
                                onClick={() => {
                                  setOpenMastersSubmenu(null);
                                  setMastersOpen(false);
                                }}
                              >
                                {child.label}
                              </LockedLink>
                            );
                          })}
                        </div>
                      </div>
                    );
                  }

                  const active =
                    item.href === "/documents"
                      ? pathname === "/documents"
                      : isActivePath(pathname, item.href);
                  return (
                    <LockedLink
                      key={item.href}
                      href={item.href}
                      allowed={allowed(item.href)}
                      role="menuitem"
                      className={active ? "active" : undefined}
                      onClick={() => setMastersOpen(false)}
                      onMouseEnter={() => setOpenMastersSubmenu(null)}
                    >
                      {item.label}
                    </LockedLink>
                  );
                })}
              </div>
            </div>

            <div
              className={`nav-dropdown${reportOpen ? " open" : ""}${reportActive ? " active" : ""}`}
              ref={reportRef}
            >
              <button
                type="button"
                className={`nav-dropdown-trigger${reportActive ? " active" : ""}`}
                aria-expanded={reportOpen}
                aria-controls={reportMenuId}
                aria-haspopup="menu"
                onClick={() => setReportOpen((open) => !open)}
              >
                Report
                <span className="nav-dropdown-caret" aria-hidden="true" />
              </button>
              <div
                id={reportMenuId}
                className="nav-dropdown-menu"
                role="menu"
                hidden={!reportOpen}
              >
                {reportLinks.map((item) => {
                  if (isReportGroup(item)) {
                    const submenuPath = item.label;
                    const submenuOpen = isSubmenuPathOpen(
                      openSubmenuPath,
                      submenuPath,
                    );
                    const groupActive = isGroupActive(pathname, item);
                    const submenuId = `${reportMenuId}-${item.label.toLowerCase()}`;
                    return (
                      <div
                        key={item.label}
                        className={`nav-submenu${submenuOpen ? " open" : ""}${groupActive ? " active" : ""}`}
                      >
                        <button
                          type="button"
                          className={`nav-submenu-trigger${groupActive ? " active" : ""}`}
                          aria-expanded={submenuOpen}
                          aria-controls={submenuId}
                          aria-haspopup="menu"
                          onClick={() =>
                            setOpenSubmenuPath(
                              openSubmenuPath === submenuPath ? null : submenuPath,
                            )
                          }
                          onMouseEnter={() => setOpenSubmenuPath(submenuPath)}
                        >
                          {item.label}
                          <span className="nav-submenu-caret" aria-hidden="true" />
                        </button>
                        <div
                          id={submenuId}
                          className="nav-submenu-menu"
                          role="menu"
                          hidden={!submenuOpen}
                          onMouseEnter={() => setOpenSubmenuPath(submenuPath)}
                        >
                          {renderReportSubmenuNodes(
                            item.children,
                            pathname,
                            item,
                            submenuPath,
                            submenuId,
                            openSubmenuPath,
                            setOpenSubmenuPath,
                            allowed,
                            () => {
                              setOpenSubmenuPath(null);
                              setReportOpen(false);
                            },
                          )}
                        </div>
                      </div>
                    );
                  }

                  const active = isActivePath(pathname, item.href);
                  return (
                    <LockedLink
                      key={item.href}
                      href={item.href}
                      allowed={allowed(item.href)}
                      role="menuitem"
                      className={active ? "active" : undefined}
                      onClick={() => {
                        setOpenSubmenuPath(null);
                        setReportOpen(false);
                      }}
                      onMouseEnter={() => setOpenSubmenuPath(null)}
                    >
                      {item.label}
                    </LockedLink>
                  );
                })}
              </div>
            </div>

            <div
              className={`nav-dropdown${documentsOpen ? " open" : ""}${documentsActive ? " active" : ""}`}
              ref={documentsRef}
            >
              <button
                type="button"
                className={`nav-dropdown-trigger${documentsActive ? " active" : ""}`}
                aria-expanded={documentsOpen}
                aria-controls={documentsMenuId}
                aria-haspopup="menu"
                onClick={() => setDocumentsOpen((open) => !open)}
              >
                Documents
                <span className="nav-dropdown-caret" aria-hidden="true" />
              </button>
              <div
                id={documentsMenuId}
                className="nav-dropdown-menu"
                role="menu"
                hidden={!documentsOpen}
              >
                {documentsLinks.map((item) => {
                  const submenuOpen = openDocumentsSubmenu === item.label;
                  const groupActive = isMastersGroupActive(pathname, item);
                  const submenuId = `${documentsMenuId}-${item.label.toLowerCase()}`;
                  return (
                    <div
                      key={item.label}
                      className={`nav-submenu${submenuOpen ? " open" : ""}${groupActive ? " active" : ""}`}
                    >
                      <button
                        type="button"
                        className={`nav-submenu-trigger${groupActive ? " active" : ""}`}
                        aria-expanded={submenuOpen}
                        aria-controls={submenuId}
                        aria-haspopup="menu"
                        onClick={() =>
                          setOpenDocumentsSubmenu((current) =>
                            current === item.label ? null : item.label,
                          )
                        }
                        onMouseEnter={() => setOpenDocumentsSubmenu(item.label)}
                      >
                        {item.label}
                        <span className="nav-submenu-caret" aria-hidden="true" />
                      </button>
                      <div
                        id={submenuId}
                        className="nav-submenu-menu nav-submenu-menu-start"
                        role="menu"
                        hidden={!submenuOpen}
                        onMouseEnter={() => setOpenDocumentsSubmenu(item.label)}
                      >
                        {item.children.map((child) => {
                          const active = isActivePath(pathname, child.href);
                          return (
                            <LockedLink
                              key={child.href}
                              href={child.href}
                              allowed={allowed(child.href)}
                              role="menuitem"
                              className={active ? "active" : undefined}
                              onClick={() => {
                                setOpenDocumentsSubmenu(null);
                                setDocumentsOpen(false);
                              }}
                            >
                              {child.label}
                            </LockedLink>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            </div>

            <span className="nav-divider" aria-hidden="true" />

            <div
              className={`nav-dropdown nav-dropdown-end${toolsOpen ? " open" : ""}${toolsActive ? " active" : ""}`}
              ref={toolsRef}
            >
              <button
                type="button"
                className={`nav-dropdown-trigger${toolsActive ? " active" : ""}`}
                aria-expanded={toolsOpen}
                aria-controls={toolsMenuId}
                aria-haspopup="menu"
                onClick={() => setToolsOpen((open) => !open)}
              >
                Tools
                {pendingCorrections > 0 ? (
                  <span className="nav-badge" aria-label={`${pendingCorrections} pending corrections`}>
                    {pendingCorrections > 99 ? "99+" : pendingCorrections}
                  </span>
                ) : null}
                <span className="nav-dropdown-caret" aria-hidden="true" />
              </button>
              <div
                id={toolsMenuId}
                className="nav-dropdown-menu nav-dropdown-menu-end"
                role="menu"
                hidden={!toolsOpen}
              >
                {toolsLinks.map((item) => {
                  const active =
                    item.href === "/options/team"
                      ? usersActive
                      : isActivePath(pathname, item.href);
                  const showBadge =
                    item.href === "/corrections" && pendingCorrections > 0;
                  return (
                    <LockedLink
                      key={item.href}
                      href={item.href}
                      allowed={
                        item.href === "/options/team"
                          ? true
                          : allowed(item.href)
                      }
                      role="menuitem"
                      className={active ? "active" : undefined}
                      onClick={() => setToolsOpen(false)}
                    >
                      <span className="nav-menu-item-row">
                        <span>{item.label}</span>
                        {showBadge ? (
                          <span className="nav-badge">{pendingCorrections}</span>
                        ) : null}
                      </span>
                    </LockedLink>
                  );
                })}
              </div>
            </div>
          </nav>
        <div className="app-header-user">
          <span className="app-header-who">{access.name}</span>
          <LogoutButton />
        </div>
      </div>
    </header>
  );
}
