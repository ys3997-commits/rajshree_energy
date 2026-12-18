"use server";

import { CustomerCategory } from "@/generated/prisma";
import { toDecimal } from "@/lib/domain/computations";
import {
  adjustCustomerDue,
  computeOverdue,
  computeVendorOverdue,
  dispatchedAmount,
  sumSalesSuppliedInCreditWindow,
  vendorOpeningPayable,
} from "@/lib/domain/customerDue";
import {
  clearCollectionCallsBeforePayment,
  collectionChangeDate,
  isoDateOnly,
} from "@/lib/domain/collectionFollowUps";
import { amountRoundsToZero, capitalizeName } from "@/lib/domain/format";
import {
  normalizeTcsCalculationBasis,
  resolveTcsBasisAsOf,
  type TcsBasisPeriod,
  type TcsCalculationBasis,
} from "@/lib/domain/purchaseRate";
import { syncImporterPurchaseOrdersToTcs } from "@/lib/domain/syncPurchaseTcs";
import { purchaseFinalFromLoadedDispatch } from "@/lib/domain/purchaseTcsAtDate";
import { Decimal } from "@prisma/client/runtime/library";
import { memoize } from "@/lib/memoryCache";
import { revalidatePath } from "next/cache";
import { prisma, type PrismaTx } from "@/lib/prisma";
import { requireSignedIn, requirePage } from "@/lib/auth/access";

export type CustomerTcsBasisHistoryRow = {
  id: string;
  basis: TcsCalculationBasis;
  effectiveFrom: string;
};

function parseIsoDay(day: string): Date {
  const trimmed = day.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new Error("Enter a valid From date");
  }
  return new Date(`${trimmed}T00:00:00.000Z`);
}

function mapTcsHistory(
  rows: Array<{ id: string; basis: string; effectiveFrom: Date }>,
): CustomerTcsBasisHistoryRow[] {
  return rows
    .map((row) => ({
      id: row.id,
      basis: normalizeTcsCalculationBasis(row.basis),
      effectiveFrom: isoDateOnly(row.effectiveFrom) ?? "",
    }))
    .filter((row) => row.effectiveFrom !== "")
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
}

async function syncCustomerTcsBasisCache(tx: PrismaTx, customerId: string) {
  const latest = await tx.customerTcsBasisHistory.findFirst({
    where: { customerId },
    orderBy: { effectiveFrom: "desc" },
    select: { basis: true },
  });
  if (!latest) return;
  await tx.customer.update({
    where: { id: customerId },
    data: { tcsCalculationBasis: latest.basis },
    select: { id: true },
  });
  await syncImporterPurchaseOrdersToTcs(tx, customerId);
}

const TCS_SYNC_TX = { maxWait: 15_000, timeout: 30_000 };

function revalidateCustomerTcsPaths() {
  revalidatePath("/", "layout");
  revalidatePath("/customers");
  revalidatePath("/payments");
  revalidatePath("/purchase-orders");
  revalidatePath("/dispatches");
  revalidatePath("/orders");
  revalidatePath("/reports");
}

async function recordTcsBasisPeriod(
  tx: PrismaTx,
  customerId: string,
  basis: TcsCalculationBasis,
  effectiveFrom = collectionChangeDate(),
) {
  const fromDate = parseIsoDay(effectiveFrom);
  await tx.customerTcsBasisHistory.upsert({
    where: {
      customerId_effectiveFrom: {
        customerId,
        effectiveFrom: fromDate,
      },
    },
    create: {
      customerId,
      basis,
      effectiveFrom: fromDate,
    },
    update: { basis },
  });
  await syncCustomerTcsBasisCache(tx, customerId);
}

export async function listCustomers(options?: { activeOnly?: boolean }) {
  await requireSignedIn();
  const rows = await prisma.customer.findMany({
    where: options?.activeOnly ? { active: true } : undefined,
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      category: true,
      active: true,
      ownerName: true,
      ownerContact: true,
      purchaserName: true,
      purchaserContact: true,
      purchaserRole: true,
      paymentInChargeName: true,
      paymentInChargeContact: true,
      paymentInChargeRole: true,
      accountantName: true,
      accountantContact: true,
      factoryContactName: true,
      factoryContactContact: true,
      factoryContactRole: true,
      email: true,
      city: true,
      state: true,
      creditDays: true,
      sector: true,
      saleExecutive: true,
      dealById: true,
      approachForFunds: true,
      dealingCompany: true,
      tcsCalculationBasis: true,
      openingDue: true,
      due: true,
      plannedCollectionCallDate: true,
      plannedSaleCallDate: true,
      createdAt: true,
      updatedAt: true,
      tcsBasisHistory: {
        orderBy: { effectiveFrom: "desc" },
        select: { id: true, basis: true, effectiveFrom: true },
      },
    },
  });
  return rows.map((row) => ({
    ...row,
    tcsBasisHistory: mapTcsHistory(row.tcsBasisHistory),
  }));
}

/** Slim customer rows for selects / fund-flow — avoids shipping full customer payloads. */
export async function listCustomersForSelect(options?: {
  activeOnly?: boolean;
}) {
  await requireSignedIn();
  const activeOnly = options?.activeOnly === true;
  return memoize(
    `opts:customers-select-tcs:${activeOnly ? "1" : "0"}`,
    30_000,
    async () => {
      const rows = await prisma.customer.findMany({
        where: activeOnly ? { active: true } : undefined,
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          category: true,
          creditDays: true,
          tcsCalculationBasis: true,
          tcsBasisHistory: {
            orderBy: { effectiveFrom: "desc" },
            select: { id: true, basis: true, effectiveFrom: true },
          },
        },
      });
      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        category: row.category,
        creditDays: row.creditDays,
        tcsCalculationBasis: row.tcsCalculationBasis,
        tcsBasisHistory: mapTcsHistory(row.tcsBasisHistory),
      }));
    },
  );
}

/** Vendor TCS basis in force on a calendar day (defaults to today IST). */
export async function resolveCustomerTcsBasis(
  customerId: string,
  asOfDate?: string | null,
): Promise<TcsCalculationBasis> {
  await requireSignedIn();
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: {
      tcsCalculationBasis: true,
      tcsBasisHistory: {
        orderBy: { effectiveFrom: "desc" },
        select: { id: true, basis: true, effectiveFrom: true },
      },
    },
  });
  if (!customer) throw new Error("Vendor not found");
  return resolveTcsBasisAsOf(
    mapTcsHistory(customer.tcsBasisHistory) as TcsBasisPeriod[],
    asOfDate ?? collectionChangeDate(),
    customer.tcsCalculationBasis,
  );
}

const CUSTOMERS_PAGE_SIZE = 20;

export type CustomerListRow = {
  id: string;
  name: string;
  category: CustomerCategory;
  active: boolean;
  ownerName: string | null;
  ownerContact: string | null;
  purchaserName: string | null;
  purchaserContact: string | null;
  purchaserRole: string | null;
  paymentInChargeName: string | null;
  paymentInChargeContact: string | null;
  paymentInChargeRole: string | null;
  accountantName: string | null;
  accountantContact: string | null;
  factoryContactName: string | null;
  factoryContactContact: string | null;
  factoryContactRole: string | null;
  email: string | null;
  city: string | null;
  state: string | null;
  creditDays: number | null;
  sector: string | null;
  saleExecutive: string | null;
  approachForFunds: string | null;
  dealingCompany: string | null;
  tcsCalculationBasis: TcsCalculationBasis;
  tcsBasisHistory: CustomerTcsBasisHistoryRow[];
  openingDue: string;
};

export type CustomerListResult = {
  rows: CustomerListRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  customerId: string;
  saleExecutive: string;
  city: string;
  state: string;
  category: string;
  sector: string;
};

export async function listCustomersPage(options?: {
  page?: number;
  pageSize?: number;
  customerId?: string;
  saleExecutive?: string;
  city?: string;
  state?: string;
  category?: string;
  sector?: string;
}): Promise<CustomerListResult> {
  await requireSignedIn();
  const pageSize = Math.max(
    1,
    Math.min(100, options?.pageSize ?? CUSTOMERS_PAGE_SIZE),
  );
  const requestedPage = Math.max(1, Math.floor(options?.page ?? 1));
  const customerId = (options?.customerId ?? "").trim();
  const saleExecutive = (options?.saleExecutive ?? "").trim();
  const city = (options?.city ?? "").trim();
  const state = (options?.state ?? "").trim();
  const category = (options?.category ?? "").trim();
  const sector = (options?.sector ?? "").trim();

  const where: {
    id?: string;
    saleExecutive?: string;
    city?: string;
    state?: string;
    category?: CustomerCategory;
    sector?: string;
  } = {};
  if (customerId) where.id = customerId;
  if (saleExecutive) where.saleExecutive = saleExecutive;
  if (city) where.city = city;
  if (state) where.state = state;
  if (sector) where.sector = sector;
  if (
    category === CustomerCategory.SUPPLIER ||
    category === CustomerCategory.TRADER ||
    category === CustomerCategory.INDUSTRY
  ) {
    where.category = category;
  }

  const hasFilter = Boolean(
    where.id ||
      where.saleExecutive ||
      where.city ||
      where.state ||
      where.category ||
      where.sector,
  );
  const total = await prisma.customer.count({
    where: hasFilter ? where : undefined,
  });
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const skip = (page - 1) * pageSize;

  const rows = await prisma.customer.findMany({
    where: hasFilter ? where : undefined,
    orderBy: { name: "asc" },
    skip,
    take: pageSize,
    select: {
      id: true,
      name: true,
      category: true,
      active: true,
      ownerName: true,
      ownerContact: true,
      purchaserName: true,
      purchaserContact: true,
      purchaserRole: true,
      paymentInChargeName: true,
      paymentInChargeContact: true,
      paymentInChargeRole: true,
      accountantName: true,
      accountantContact: true,
      factoryContactName: true,
      factoryContactContact: true,
      factoryContactRole: true,
      email: true,
      city: true,
      state: true,
      creditDays: true,
      sector: true,
      saleExecutive: true,
      approachForFunds: true,
      dealingCompany: true,
      tcsCalculationBasis: true,
      openingDue: true,
      tcsBasisHistory: {
        orderBy: { effectiveFrom: "desc" },
        select: { id: true, basis: true, effectiveFrom: true },
      },
    },
  });

  return {
    rows: rows.map((customer) => ({
      ...customer,
      tcsBasisHistory: mapTcsHistory(customer.tcsBasisHistory),
      openingDue: customer.openingDue.toString(),
    })),
    total,
    page,
    pageSize,
    totalPages,
    customerId,
    saleExecutive,
    city,
    state,
    category:
      category === CustomerCategory.SUPPLIER ||
      category === CustomerCategory.TRADER ||
      category === CustomerCategory.INDUSTRY
        ? category
        : "",
    sector,
  };
}

export type CustomerDueRow = {
  id: string;
  name: string;
  category: CustomerCategory;
  ownerName: string | null;
  ownerContact: string | null;
  paymentInChargeName: string | null;
  paymentInChargeContact: string | null;
  paymentInChargeRole: string | null;
  saleExecutive: string | null;
  approachForFunds: string | null;
  city: string | null;
  state: string | null;
  sector: string | null;
  dealingCompany: string | null;
  creditDays: number | null;
  plannedCollectionCallDate: string | null;
  collectionFollowUp1: string | null;
  collectionFollowUp2: string | null;
  collectionFollowUp3: string | null;
  collectionThrough: "CALL" | "SMS" | null;
  due: string;
  overdue: string;
  lastPaymentDate: string | null;
  lastPaymentAmount: string | null;
};

/** Customers whose total due shows as a non-zero rupee amount, highest due first. */
export async function listCustomersWithDue(): Promise<CustomerDueRow[]> {
  await requireSignedIn();
  const customers = await prisma.customer.findMany({
    where: {
      OR: [{ due: { gte: "0.5" } }, { due: { lt: "-0.5" } }],
    },
    select: {
      id: true,
      name: true,
      category: true,
      ownerName: true,
      ownerContact: true,
      paymentInChargeName: true,
      paymentInChargeContact: true,
      paymentInChargeRole: true,
      due: true,
      openingDue: true,
      creditDays: true,
      saleExecutive: true,
      approachForFunds: true,
      city: true,
      state: true,
      sector: true,
      dealingCompany: true,
      plannedCollectionCallDate: true,
      collectionFollowUp1: true,
      collectionFollowUp2: true,
      collectionFollowUp3: true,
      collectionThrough: true,
    },
    orderBy: { due: "desc" },
  });

  if (customers.length === 0) return [];

  const ids = customers.map((c) => c.id);
  const [saleDispatches, purchaseDispatches, payments] = await Promise.all([
    prisma.dispatch.findMany({
      where: { order: { customerId: { in: ids } } },
      select: {
        dispatchDate: true,
        dispatchedQuantity: true,
        order: {
          select: {
            customerId: true,
            finalRate: true,
          },
        },
      },
    }),
    prisma.dispatch.findMany({
      where: { purchaseOrder: { importerId: { in: ids } } },
      select: {
        dispatchDate: true,
        dispatchedQuantity: true,
        purchaseOrder: {
          select: {
            importerId: true,
            rate: true,
            finalRate: true,
            tcsCalculationBasis: true,
            importer: {
              select: {
                tcsCalculationBasis: true,
                tcsBasisHistory: {
                  select: { basis: true, effectiveFrom: true },
                },
              },
            },
          },
        },
      },
    }),
    prisma.payment.findMany({
      where: { customerId: { in: ids } },
      select: {
        customerId: true,
        date: true,
        amount: true,
        direction: true,
        createdAt: true,
      },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    }),
  ]);

  const supplyLinesByCustomer = new Map<
    string,
    { amount: Decimal; supplyDate: Date }[]
  >();
  for (const row of saleDispatches) {
    const customerId = row.order.customerId;
    const amount = dispatchedAmount(
      row.order.finalRate,
      row.dispatchedQuantity,
    );
    if (amount.lte(0)) continue;
    const list = supplyLinesByCustomer.get(customerId) ?? [];
    list.push({ amount, supplyDate: row.dispatchDate });
    supplyLinesByCustomer.set(customerId, list);
  }

  const purchaseSupplyLinesByCustomer = new Map<
    string,
    { amount: Decimal; supplyDate: Date }[]
  >();
  for (const row of purchaseDispatches) {
    const customerId = row.purchaseOrder.importerId;
    const amount = dispatchedAmount(
      purchaseFinalFromLoadedDispatch(row),
      row.dispatchedQuantity,
    );
    if (amount.lte(0)) continue;
    const list = purchaseSupplyLinesByCustomer.get(customerId) ?? [];
    list.push({ amount, supplyDate: row.dispatchDate });
    purchaseSupplyLinesByCustomer.set(customerId, list);
  }

  const paymentsByCustomer = new Map<string, typeof payments>();
  for (const payment of payments) {
    if (!payment.customerId) continue;
    const list = paymentsByCustomer.get(payment.customerId) ?? [];
    list.push(payment);
    paymentsByCustomer.set(payment.customerId, list);
  }

  return customers.flatMap((customer) => {
    if (amountRoundsToZero(customer.due)) return [];
    const customerPayments = paymentsByCustomer.get(customer.id) ?? [];
    const isVendor = customer.category === CustomerCategory.SUPPLIER;
    const asOf = new Date();
    const creditDays = customer.creditDays ?? 0;
    const overdue = isVendor
      ? computeVendorOverdue(
          customer.due,
          customer.creditDays,
          sumSalesSuppliedInCreditWindow(
            purchaseSupplyLinesByCustomer.get(customer.id) ?? [],
            creditDays,
            asOf,
            vendorOpeningPayable(customer.openingDue),
          ),
        )
      : computeOverdue(
          customer.due,
          customer.creditDays,
          sumSalesSuppliedInCreditWindow(
            supplyLinesByCustomer.get(customer.id) ?? [],
            creditDays,
            asOf,
            customer.openingDue,
          ),
        );
    const last = customerPayments[0] ?? null;
    const calls = clearCollectionCallsBeforePayment(
      {
        plannedCallDate: isoDateOnly(customer.plannedCollectionCallDate),
        followUp1: isoDateOnly(customer.collectionFollowUp1),
        followUp2: isoDateOnly(customer.collectionFollowUp2),
        followUp3: isoDateOnly(customer.collectionFollowUp3),
      },
      isoDateOnly(last?.date),
    );

    return {
      id: customer.id,
      name: customer.name,
      category: customer.category,
      ownerName: customer.ownerName,
      ownerContact: customer.ownerContact,
      paymentInChargeName: customer.paymentInChargeName,
      paymentInChargeContact: customer.paymentInChargeContact,
      paymentInChargeRole: customer.paymentInChargeRole,
      saleExecutive: customer.saleExecutive,
      approachForFunds: customer.approachForFunds,
      city: customer.city,
      state: customer.state,
      sector: customer.sector,
      dealingCompany: customer.dealingCompany,
      creditDays: customer.creditDays,
      plannedCollectionCallDate: calls.plannedCallDate,
      collectionFollowUp1: calls.followUp1,
      collectionFollowUp2: calls.followUp2,
      collectionFollowUp3: calls.followUp3,
      collectionThrough: customer.collectionThrough,
      due: customer.due.toString(),
      overdue: overdue.toString(),
      lastPaymentDate: last ? last.date.toISOString().slice(0, 10) : null,
      lastPaymentAmount: last ? last.amount.toString() : null,
    };
  });
}

/** Lightweight lookup for sale-order form auto-fill. */
export async function getCustomerOrderDefaults(customerId: string) {
  await requireSignedIn();
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: { id: true, category: true, creditDays: true, active: true },
  });
  if (!customer) throw new Error("Customer not found");
  if (!customer.active) throw new Error("Customer is inactive");
  return customer;
}

export type CustomerInput = {
  name: string;
  category: CustomerCategory;
  active?: boolean;
  ownerName?: string | null;
  ownerContact?: string | null;
  purchaserName?: string | null;
  purchaserContact?: string | null;
  purchaserRole?: string | null;
  paymentInChargeName?: string | null;
  paymentInChargeContact?: string | null;
  paymentInChargeRole?: string | null;
  accountantName?: string | null;
  accountantContact?: string | null;
  factoryContactName?: string | null;
  factoryContactContact?: string | null;
  factoryContactRole?: string | null;
  email?: string | null;
  city?: string | null;
  state?: string | null;
  creditDays?: number | null;
  sector?: string | null;
  saleExecutive?: string | null;
  approachForFunds?: string | null;
  dealingCompany?: string | null;
  tcsCalculationBasis?: TcsCalculationBasis | null;
  /** Carry-forward balance before this system; included in total due. */
  openingDue?: string | number | null;
};

function normalizePhone(value: string | null | undefined): string | null {
  if (!value) return null;
  const digits = value.replace(/\D/g, "");
  return digits || null;
}

function parseOpeningDue(value: string | number | null | undefined): Decimal {
  if (value === undefined || value === null || value === "") {
    return new Decimal(0);
  }
  const d = toDecimal(value);
  if (!d.isFinite()) {
    throw new Error("Opening due must be a valid amount");
  }
  return d.toDecimalPlaces(2);
}

async function assertUniqueCustomerName(
  name: string,
  options?: { excludeId?: string },
) {
  const normalizedName = capitalizeName(name) ?? name.trim();
  const existing = await prisma.customer.findFirst({
    where: {
      ...(options?.excludeId ? { id: { not: options.excludeId } } : {}),
      name: {
        equals: normalizedName,
        mode: "insensitive",
      },
    },
    select: { id: true },
  });
  if (existing) {
    throw new Error(`Customer "${normalizedName}" already exists`);
  }
}

function toCustomerData(input: CustomerInput) {
  const isIndustry = input.category === CustomerCategory.INDUSTRY;
  return {
    name: capitalizeName(input.name) ?? input.name.trim(),
    category: input.category,
    active: input.active ?? true,
    ownerName: capitalizeName(input.ownerName),
    ownerContact: normalizePhone(input.ownerContact),
    purchaserName: capitalizeName(input.purchaserName),
    purchaserContact: normalizePhone(input.purchaserContact),
    purchaserRole: input.purchaserRole || null,
    paymentInChargeName: capitalizeName(input.paymentInChargeName),
    paymentInChargeContact: normalizePhone(input.paymentInChargeContact),
    paymentInChargeRole: input.paymentInChargeRole || null,
    accountantName: capitalizeName(input.accountantName),
    accountantContact: normalizePhone(input.accountantContact),
    factoryContactName: isIndustry
      ? capitalizeName(input.factoryContactName)
      : null,
    factoryContactContact: isIndustry
      ? normalizePhone(input.factoryContactContact)
      : null,
    factoryContactRole: isIndustry ? input.factoryContactRole || null : null,
    email: input.email || null,
    city: input.city || null,
    state: input.state || null,
    creditDays:
      input.creditDays === undefined || input.creditDays === null
        ? null
        : input.creditDays,
    sector: input.sector || null,
    saleExecutive: input.saleExecutive || null,
    approachForFunds: input.approachForFunds || null,
    dealingCompany: input.dealingCompany || null,
    tcsCalculationBasis: normalizeTcsCalculationBasis(input.tcsCalculationBasis),
  };
}

export async function createCustomer(input: CustomerInput) {
  await requirePage("customers");
  await assertUniqueCustomerName(input.name);
  const openingDue = parseOpeningDue(input.openingDue);
  const data = toCustomerData(input);
  const fromDay = collectionChangeDate();
  await prisma.customer.create({
    data: {
      ...data,
      openingDue,
      due: openingDue,
      tcsBasisHistory: {
        create: {
          basis: data.tcsCalculationBasis,
          effectiveFrom: parseIsoDay(fromDay),
        },
      },
    },
    select: { id: true },
  });
  revalidateCustomerTcsPaths();
}

export async function updateCustomer(id: string, input: CustomerInput) {
  await requirePage("customers");
  await assertUniqueCustomerName(input.name, { excludeId: id });
  const openingDue = parseOpeningDue(input.openingDue);
  const data = toCustomerData(input);
  await prisma.$transaction(async (tx) => {
    const existing = await tx.customer.findUniqueOrThrow({
      where: { id },
      select: {
        openingDue: true,
        tcsCalculationBasis: true,
        createdAt: true,
        _count: { select: { tcsBasisHistory: true } },
      },
    });
    await tx.customer.update({
      where: { id },
      data: {
        ...data,
        openingDue,
      },
      select: { id: true },
    });
    if (existing._count.tcsBasisHistory === 0) {
      await recordTcsBasisPeriod(
        tx,
        id,
        data.tcsCalculationBasis,
        isoDateOnly(existing.createdAt) ?? collectionChangeDate(),
      );
    } else if (data.tcsCalculationBasis !== existing.tcsCalculationBasis) {
      await recordTcsBasisPeriod(tx, id, data.tcsCalculationBasis);
    }
    const delta = openingDue.minus(toDecimal(existing.openingDue));
    await adjustCustomerDue(tx, id, delta);
  }, TCS_SYNC_TX);
  revalidateCustomerTcsPaths();
}

export async function updateCustomerTcsBasisHistory(
  historyId: string,
  input: {
    basis: TcsCalculationBasis;
    effectiveFrom: string;
  },
) {
  await requirePage("customers");
  const basis = normalizeTcsCalculationBasis(input.basis);
  const fromDate = parseIsoDay(input.effectiveFrom);

  await prisma.$transaction(async (tx) => {
    const existing = await tx.customerTcsBasisHistory.findUnique({
      where: { id: historyId },
      select: { id: true, customerId: true, effectiveFrom: true },
    });
    if (!existing) throw new Error("TCS history not found");

    const nextDay = isoDateOnly(fromDate) ?? "";
    const currentDay = isoDateOnly(existing.effectiveFrom) ?? "";
    if (nextDay !== currentDay) {
      const clash = await tx.customerTcsBasisHistory.findFirst({
        where: {
          customerId: existing.customerId,
          effectiveFrom: fromDate,
          id: { not: historyId },
        },
        select: { id: true },
      });
      if (clash) {
        throw new Error("Another TCS change already starts on that date");
      }
    }

    await tx.customerTcsBasisHistory.update({
      where: { id: historyId },
      data: { basis, effectiveFrom: fromDate },
      select: { id: true },
    });
    await syncCustomerTcsBasisCache(tx, existing.customerId);
  }, TCS_SYNC_TX);

  revalidateCustomerTcsPaths();
}

export async function deleteCustomerTcsBasisHistory(historyId: string) {
  await requirePage("customers");

  await prisma.$transaction(async (tx) => {
    const existing = await tx.customerTcsBasisHistory.findUnique({
      where: { id: historyId },
      select: { id: true, customerId: true },
    });
    if (!existing) throw new Error("TCS history not found");

    const count = await tx.customerTcsBasisHistory.count({
      where: { customerId: existing.customerId },
    });
    if (count <= 1) {
      throw new Error("Keep at least one TCS history entry");
    }

    await tx.customerTcsBasisHistory.delete({
      where: { id: historyId },
      select: { id: true },
    });
    await syncCustomerTcsBasisCache(tx, existing.customerId);
  }, TCS_SYNC_TX);

  revalidateCustomerTcsPaths();
}

export async function deleteCustomer(id: string) {
  await requirePage("customers");
  await prisma.customer.delete({ where: { id }, select: { id: true } });
  revalidatePath("/customers");
}
