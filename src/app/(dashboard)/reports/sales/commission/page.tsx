import Link from "next/link";
import { requirePage } from "@/lib/auth/access";
import {
  getSalesCommissionReport,
  type SalesCommissionProductFilter,
} from "@/lib/actions/salesCommission";
import { SalesCommissionClient } from "./SalesCommissionClient";

type SearchParams = Promise<{
  dateFrom?: string;
  dateTo?: string;
  exec?: string;
  product?: string;
}>;

function parseProduct(value: string | undefined): SalesCommissionProductFilter {
  const trimmed = value?.trim().toLowerCase() ?? "";
  if (trimmed === "domestic" || trimmed === "imported") return trimmed;
  return "";
}

function monthStartLocal(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}-01`;
}

function monthEndLocal(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = d.getMonth();
  const last = new Date(y, m + 1, 0).getDate();
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
}

export default async function SalesCommissionPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await requirePage("reports-sales-commission");
  const sp = await searchParams;
  const dateFrom = sp.dateFrom?.trim() || monthStartLocal();
  const dateTo = sp.dateTo?.trim() || monthEndLocal();
  const saleExecutive = sp.exec?.trim() || "";
  const product = parseProduct(sp.product);

  const report = await getSalesCommissionReport({
    dateFrom,
    dateTo,
    saleExecutive: saleExecutive || undefined,
    product: product || undefined,
  });

  return (
    <div className="sales-commission-page">
      <div className="page-header">
        <div>
          <p className="page-eyebrow">
            <Link href="/reports">Report</Link>
            <span aria-hidden="true"> · </span>
            Sales
            <span aria-hidden="true"> · </span>
            Commission on Sales
          </p>
          <h1 className="page-title">Commission on Sales</h1>
        </div>
      </div>

      <SalesCommissionClient
        report={report}
        dateFrom={dateFrom}
        dateTo={dateTo}
        saleExecutive={saleExecutive}
        product={product}
      />
    </div>
  );
}
