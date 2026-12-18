export type Access =
  | { kind: "owner"; name: string; pageKeys: "all" }
  | {
      kind: "staff";
      id: string;
      name: string;
      role: "Admin" | "Team";
      pageKeys: string[];
      collectionSalesExecs: string[];
      salesEngineSalesExecs: string[];
      saleOrderSalesExecs: string[];
      purchaseOrderSalesExecs: string[];
      ageingReportSalesExecs: string[];
      customerLedgerSalesExecs: string[];
      /** Active edit passes: page still open, window started, not ended or cancelled. */
      editPasses: { pageKey: string; endsAt: string }[];
    }
  | { kind: "none" };
