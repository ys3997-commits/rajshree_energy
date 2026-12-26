"use client";

import { createContext, useContext, type ReactNode } from "react";
import { CustomerCategory, DispatchTerms } from "@/generated/prisma";
import type {
  TcsBasisPeriod,
  TcsCalculationBasis,
} from "@/lib/domain/purchaseRate";

export type DispatchEditOrderOpt = {
  poNumber: string;
  balanceOrder: string | null;
  rate: string | null;
  customer: { name: string; category: CustomerCategory } | null;
};

export type DispatchEditPurchaseOpt = {
  poNumber: string;
  balanceOrder: string | null;
  rate: string | null;
  tcsCalculationBasis?: TcsCalculationBasis | null;
  importer: { name: string } | null;
  vessel: { vesselName: string } | null;
  qualityClass: {
    domestic: boolean;
    origin: { name: string };
    qualityOption: { name: string };
  } | null;
};

export type DispatchEditOptions = {
  orders: DispatchEditOrderOpt[];
  purchaseOrders: DispatchEditPurchaseOpt[];
  transporters: Array<{ id: string; name: string }>;
  customers: Array<{
    id: string;
    name: string;
    category: CustomerCategory;
    tcsCalculationBasis?: TcsCalculationBasis | null;
    tcsBasisHistory?: TcsBasisPeriod[] | null;
  }>;
  vessels: Array<{ id: string; vesselName: string }>;
  suggestedPo: string;
  suggestedPurchasePo: string;
};

const DispatchEditOptionsContext = createContext<DispatchEditOptions | null>(
  null,
);

export function DispatchEditOptionsProvider({
  value,
  children,
}: {
  value: DispatchEditOptions;
  children: ReactNode;
}) {
  return (
    <DispatchEditOptionsContext.Provider value={value}>
      {children}
    </DispatchEditOptionsContext.Provider>
  );
}

export function useDispatchEditOptions(): DispatchEditOptions {
  const value = useContext(DispatchEditOptionsContext);
  if (!value) {
    throw new Error("Dispatch edit options are missing");
  }
  return value;
}

export type { DispatchTerms };
