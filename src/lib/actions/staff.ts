"use server";

import { requireOwner } from "@/lib/auth/access";
import { isAdminRole } from "@/lib/auth/fullPower";
import {
  expandStaffPageKeys,
  GRANTABLE_PAGES,
  isDocumentMenuPageKey,
  LEGACY_BANK_PAGE_KEY,
  LEGACY_OPTIONS_PAGE_KEY,
  LEGACY_UPDATE_PAGE_KEY,
  LEGACY_DISPATCH_PAGE_KEY,
  UPDATE_SUB_PAGE_KEYS,
} from "@/lib/auth/pages";
import {
  AGEING_REPORT_PAGE_KEY,
  COLLECTION_ENGINE_PAGE_KEY,
  CUSTOMER_LEDGER_PAGE_KEY,
  normalizeExecScopeForSave,
  normalizeStoredExecScope,
  PURCHASE_ORDERS_PAGE_KEY,
  REPORT_EXEC_ALL,
  SALE_ORDERS_PAGE_KEY,
  SALES_ENGINE_PAGE_KEY,
  validateExecScopeForSave,
} from "@/lib/auth/report-exec-access";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { usernameFromName } from "@/lib/auth/username";
import { capitalizeName } from "@/lib/domain/format";
import { forgetMemoPrefix } from "@/lib/memoryCache";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";

const STAFF_PATHS = [
  "/options",
  "/",
  "/customers",
  "/orders",
  "/dispatches",
  "/dispatches/reconciliation",
  "/bills",
  "/corrections",
  "/reports/ledger",
] as const;
const GRANTABLE_KEYS = new Set(GRANTABLE_PAGES.map((page) => page.key));

function revalidateStaffPaths() {
  forgetMemoPrefix("staff:");
  forgetMemoPrefix("staff-passes:");
  for (const path of STAFF_PATHS) {
    revalidatePath(path);
  }
}

function publicStaff<T extends { passwordHash?: string | null }>(row: T) {
  const { passwordHash, ...rest } = row;
  return {
    ...rest,
    hasLogin: Boolean(passwordHash),
  };
}

function normalizePageKeys(pageKeys: string[] | undefined): string[] {
  const unique = new Set<string>();
  for (const key of expandStaffPageKeys(pageKeys ?? [])) {
    if (
      key === LEGACY_UPDATE_PAGE_KEY ||
      key === LEGACY_DISPATCH_PAGE_KEY ||
      key === LEGACY_BANK_PAGE_KEY ||
      key === LEGACY_OPTIONS_PAGE_KEY
    ) {
      continue;
    }
    if (GRANTABLE_KEYS.has(key) || isDocumentMenuPageKey(key)) unique.add(key);
  }
  return [...unique];
}

function normalizeStaffExecScopes(input: {
  pageKeys: string[];
  collectionSalesExecs?: string[];
  salesEngineSalesExecs?: string[];
  saleOrderSalesExecs?: string[];
  purchaseOrderSalesExecs?: string[];
  ageingReportSalesExecs?: string[];
  customerLedgerSalesExecs?: string[];
}) {
  const hasCollection = input.pageKeys.includes(COLLECTION_ENGINE_PAGE_KEY);
  const hasSalesEngine = input.pageKeys.includes(SALES_ENGINE_PAGE_KEY);
  const hasSaleOrders = input.pageKeys.includes(SALE_ORDERS_PAGE_KEY);
  const hasPurchaseOrders = input.pageKeys.includes(PURCHASE_ORDERS_PAGE_KEY);
  const hasAgeingReport = input.pageKeys.includes(AGEING_REPORT_PAGE_KEY);
  const hasCustomerLedger = input.pageKeys.includes(CUSTOMER_LEDGER_PAGE_KEY);

  validateExecScopeForSave(
    input.collectionSalesExecs ?? [],
    hasCollection,
    "Collection Engine",
  );
  validateExecScopeForSave(
    input.salesEngineSalesExecs ?? [],
    hasSalesEngine,
    "Sales Engine",
  );
  validateExecScopeForSave(
    input.saleOrderSalesExecs ?? [],
    hasSaleOrders,
    "Sale orders",
  );
  validateExecScopeForSave(
    input.purchaseOrderSalesExecs ?? [],
    hasPurchaseOrders,
    "Purchase orders",
  );
  validateExecScopeForSave(
    input.ageingReportSalesExecs ?? [],
    hasAgeingReport,
    "Ageing Report",
  );
  validateExecScopeForSave(
    input.customerLedgerSalesExecs ?? [],
    hasCustomerLedger,
    "Customer Ledger",
  );

  return {
    collectionSalesExecs: normalizeExecScopeForSave(
      input.collectionSalesExecs ?? [],
      hasCollection,
    ),
    salesEngineSalesExecs: normalizeExecScopeForSave(
      input.salesEngineSalesExecs ?? [],
      hasSalesEngine,
    ),
    saleOrderSalesExecs: normalizeExecScopeForSave(
      input.saleOrderSalesExecs ?? [],
      hasSaleOrders,
    ),
    purchaseOrderSalesExecs: normalizeExecScopeForSave(
      input.purchaseOrderSalesExecs ?? [],
      hasPurchaseOrders,
    ),
    ageingReportSalesExecs: normalizeExecScopeForSave(
      input.ageingReportSalesExecs ?? [],
      hasAgeingReport,
    ),
    customerLedgerSalesExecs: normalizeExecScopeForSave(
      input.customerLedgerSalesExecs ?? [],
      hasCustomerLedger,
    ),
  };
}

function staffRow<T extends {
  pageKeys: string[];
  collectionSalesExecs: string[];
  salesEngineSalesExecs: string[];
  saleOrderSalesExecs: string[];
  purchaseOrderSalesExecs: string[];
  ageingReportSalesExecs: string[];
  customerLedgerSalesExecs: string[];
}>(row: T) {
  const pageKeys = normalizePageKeys(row.pageKeys);
  return {
    ...row,
    pageKeys,
    collectionSalesExecs: normalizeStoredExecScope(
      row.collectionSalesExecs,
      pageKeys.includes(COLLECTION_ENGINE_PAGE_KEY),
    ),
    salesEngineSalesExecs: normalizeStoredExecScope(
      row.salesEngineSalesExecs,
      pageKeys.includes(SALES_ENGINE_PAGE_KEY),
    ),
    saleOrderSalesExecs: normalizeStoredExecScope(
      row.saleOrderSalesExecs,
      pageKeys.includes(SALE_ORDERS_PAGE_KEY),
    ),
    purchaseOrderSalesExecs: normalizeStoredExecScope(
      row.purchaseOrderSalesExecs,
      pageKeys.includes(PURCHASE_ORDERS_PAGE_KEY),
    ),
    ageingReportSalesExecs: normalizeStoredExecScope(
      row.ageingReportSalesExecs,
      pageKeys.includes(AGEING_REPORT_PAGE_KEY),
    ),
    customerLedgerSalesExecs: normalizeStoredExecScope(
      row.customerLedgerSalesExecs,
      pageKeys.includes(CUSTOMER_LEDGER_PAGE_KEY),
    ),
  };
}

async function assertUsernameAvailable(name: string, exceptStaffId?: string) {
  const username = usernameFromName(name);
  if (!username.includes(".")) {
    throw new Error("Login needs a first and last name, like Prakash Surana");
  }
  const others = await prisma.staff.findMany({
    where: {
      passwordHash: { not: null },
      ...(exceptStaffId ? { id: { not: exceptStaffId } } : {}),
    },
    select: { name: true },
  });
  if (others.some((row) => usernameFromName(row.name) === username)) {
    throw new Error(`Username ${username} is already used`);
  }
}

async function assertPasswordAvailable(password: string, exceptStaffId?: string) {
  const others = await prisma.staff.findMany({
    where: {
      passwordHash: { not: null },
      ...(exceptStaffId ? { id: { not: exceptStaffId } } : {}),
    },
    select: { passwordHash: true },
  });
  for (const row of others) {
    if (row.passwordHash && (await verifyPassword(password, row.passwordHash))) {
      throw new Error("That password is already used by another person");
    }
  }
}

function staffRole(role: string | null | undefined): "Admin" | "Team" {
  return isAdminRole(role) ? "Admin" : "Team";
}

function pagesForRole(role: "Admin" | "Team", requested: string[] | undefined): string[] {
  if (role !== "Admin") return normalizePageKeys(requested);
  return normalizePageKeys([
    ...GRANTABLE_PAGES.map((page) => page.key),
    ...(requested ?? []),
  ]);
}

function scopesForRole(
  role: "Admin" | "Team",
  pageKeys: string[],
  input: {
    collectionSalesExecs?: string[];
    salesEngineSalesExecs?: string[];
    saleOrderSalesExecs?: string[];
    purchaseOrderSalesExecs?: string[];
    ageingReportSalesExecs?: string[];
    customerLedgerSalesExecs?: string[];
  },
) {
  const every = [REPORT_EXEC_ALL];
  return normalizeStaffExecScopes({
    pageKeys,
    collectionSalesExecs: role === "Admin" ? every : input.collectionSalesExecs,
    salesEngineSalesExecs: role === "Admin" ? every : input.salesEngineSalesExecs,
    saleOrderSalesExecs: role === "Admin" ? every : input.saleOrderSalesExecs,
    purchaseOrderSalesExecs: role === "Admin" ? every : input.purchaseOrderSalesExecs,
    ageingReportSalesExecs: role === "Admin" ? every : input.ageingReportSalesExecs,
    customerLedgerSalesExecs: role === "Admin" ? every : input.customerLedgerSalesExecs,
  });
}

export async function listStaff() {
  await requireOwner();
  const rows = await prisma.staff.findMany({ orderBy: { name: "asc" } });
  return rows.map((row) => publicStaff(staffRow(row)));
}

export async function createStaff(input: {
  name: string;
  role?: string | null;
  password?: string | null;
  pageKeys?: string[];
  collectionSalesExecs?: string[];
  salesEngineSalesExecs?: string[];
  saleOrderSalesExecs?: string[];
  purchaseOrderSalesExecs?: string[];
  ageingReportSalesExecs?: string[];
  customerLedgerSalesExecs?: string[];
}) {
  await requireOwner();
  const name = capitalizeName(input.name);
  if (!name) throw new Error("Name is required");
  const password = input.password?.trim() || "";
  const role = staffRole(input.role);
  const pageKeys = pagesForRole(role, input.pageKeys);
  const execScopes = scopesForRole(role, pageKeys, input);

  let passwordHash: string | null = null;
  if (password) {
    if (password.length < 6) throw new Error("Password must be at least 6 characters");
    if (pageKeys.length === 0) {
      throw new Error("Select at least one page for login access");
    }
    await assertUsernameAvailable(name);
    await assertPasswordAvailable(password);
    passwordHash = await hashPassword(password);
  }

  const row = await prisma.staff.create({
    data: {
      name,
      role,
      passwordHash,
      pageKeys: passwordHash ? pageKeys : [],
      collectionSalesExecs: passwordHash ? execScopes.collectionSalesExecs : [],
      salesEngineSalesExecs: passwordHash ? execScopes.salesEngineSalesExecs : [],
      saleOrderSalesExecs: passwordHash ? execScopes.saleOrderSalesExecs : [],
      purchaseOrderSalesExecs: passwordHash ? execScopes.purchaseOrderSalesExecs : [],
      ageingReportSalesExecs: passwordHash ? execScopes.ageingReportSalesExecs : [],
      customerLedgerSalesExecs: passwordHash ? execScopes.customerLedgerSalesExecs : [],
    },
  });
  revalidateStaffPaths();
  return publicStaff(staffRow(row));
}

export async function updateStaff(
  id: string,
  input: {
    name: string;
    role?: string | null;
    password?: string | null;
    pageKeys?: string[];
    collectionSalesExecs?: string[];
    salesEngineSalesExecs?: string[];
    saleOrderSalesExecs?: string[];
    purchaseOrderSalesExecs?: string[];
    ageingReportSalesExecs?: string[];
    customerLedgerSalesExecs?: string[];
    disableLogin?: boolean;
  },
) {
  await requireOwner();
  const name = capitalizeName(input.name);
  if (!name) throw new Error("Name is required");

  const existing = await prisma.staff.findUnique({ where: { id } });
  if (!existing) throw new Error("Person not found");

  const role = staffRole(input.role);
  const pageKeys = pagesForRole(role, input.pageKeys);
  const execScopes = scopesForRole(role, pageKeys, input);
  let passwordHash = existing.passwordHash;
  let nextPages = existing.pageKeys;
  let nextCollectionExecs = existing.collectionSalesExecs;
  let nextSalesEngineExecs = existing.salesEngineSalesExecs;
  let nextSaleOrderExecs = existing.saleOrderSalesExecs;
  let nextPurchaseOrderExecs = existing.purchaseOrderSalesExecs;
  let nextAgeingReportExecs = existing.ageingReportSalesExecs;
  let nextCustomerLedgerExecs = existing.customerLedgerSalesExecs;

  if (input.disableLogin) {
    passwordHash = null;
    nextPages = [];
    nextCollectionExecs = [];
    nextSalesEngineExecs = [];
    nextSaleOrderExecs = [];
    nextPurchaseOrderExecs = [];
    nextAgeingReportExecs = [];
    nextCustomerLedgerExecs = [];
  } else {
    const password = input.password?.trim() || "";
    if (password) {
      if (password.length < 6) throw new Error("Password must be at least 6 characters");
      await assertPasswordAvailable(password, id);
      passwordHash = await hashPassword(password);
    }
    if (passwordHash) {
      await assertUsernameAvailable(name, id);
      if (pageKeys.length === 0) {
        throw new Error("Select at least one page for login access");
      }
      nextPages = pageKeys;
      nextCollectionExecs = execScopes.collectionSalesExecs;
      nextSalesEngineExecs = execScopes.salesEngineSalesExecs;
      nextSaleOrderExecs = execScopes.saleOrderSalesExecs;
      nextPurchaseOrderExecs = execScopes.purchaseOrderSalesExecs;
      nextAgeingReportExecs = execScopes.ageingReportSalesExecs;
      nextCustomerLedgerExecs = execScopes.customerLedgerSalesExecs;
    } else {
      nextPages = [];
      nextCollectionExecs = [];
      nextSalesEngineExecs = [];
      nextSaleOrderExecs = [];
      nextPurchaseOrderExecs = [];
      nextAgeingReportExecs = [];
      nextCustomerLedgerExecs = [];
    }
  }

  const row = await prisma.staff.update({
    where: { id },
    data: {
      name,
      role,
      passwordHash,
      pageKeys: nextPages,
      collectionSalesExecs: nextCollectionExecs,
      salesEngineSalesExecs: nextSalesEngineExecs,
      saleOrderSalesExecs: nextSaleOrderExecs,
      purchaseOrderSalesExecs: nextPurchaseOrderExecs,
      ageingReportSalesExecs: nextAgeingReportExecs,
      customerLedgerSalesExecs: nextCustomerLedgerExecs,
    },
  });
  revalidateStaffPaths();
  return publicStaff(staffRow(row));
}

export async function deleteStaff(id: string) {
  await requireOwner();
  await prisma.staff.delete({ where: { id } });
  revalidateStaffPaths();
}
