import { LockedLink } from "@/components/LockedLink";
import Link from "next/link";
import { getCurrentAccess } from "@/lib/auth/access";
import { canAccessPath } from "@/lib/auth/pages";

/** Sorted alphabetically by title. */
const reports = [
  {
    href: "/reports/bank-balances",
    title: "Bank Balances",
    desc: "Current balance for each bank account.",
  },
  {
    href: "/reports/bank/discount",
    title: "Discount",
    desc: "Discounts received from or paid to customers, transporters, and investments.",
  },
  {
    href: "/reports/bank-statement",
    title: "Bank Statement",
    desc: "Statement for each bank account from Masters → Bank → Create Bank Account.",
  },
  {
    href: "/reports/ageing-report",
    title: "Ageing Report",
    desc: "Customer outstanding split by 10-day due buckets.",
  },

  {
    href: "/reports/collection",
    title: "Collection Engine",
    desc: "Buyer collection balances and planned calls.",
  },
  {
    href: "/reports/customer-analysis",
    title: "Customer Analysis",
    desc: "Customer-level orders, payments, and balance analysis.",
  },
  {
    href: "/reports/expenses-analysis",
    title: "Expenses Analysis",
    desc: "Indirect expenses from Bank → Expenses, summarised by category with drill-down.",
  },
  {
    href: "/reports/dispatch-analysis",
    title: "Dispatch Analysis",
    desc: "Purchase, sale, freight, and basic-rate profit for every dispatch.",
  },
  {
    href: "/reports/vendor-analysis",
    title: "Vendor Analysis",
    desc: "Vendor-level purchase volume, due, and margin analysis.",
  },
  {
    href: "/reports/analysis",
    title: "Sale Analysis",
    desc: "Sale-side dispatched quantity by product, state, and city.",
  },
  {
    href: "/reports/profit-analysis",
    title: "Profit Analysis",
    desc: "Domestic and imported quantity and profit, daily or monthly.",
  },
  {
    href: "/reports/purchase-sale",
    title: "Purchase / Sale",
    desc: "Quantity, purchase amount, sale amount, and profit, daily or monthly.",
  },
  {
    href: "/reports/ledger",
    title: "Ledger",
    desc: "Customer ledger of dues, payments, and discounts.",
  },
  {
    href: "/reports/master-dispatch",
    title: "Dispatch Register",
    desc: "Purchase, sale, freight, and basic-rate profit for every dispatch.",
  },
  {
    href: "/reports/do-in-hand",
    title: "DO in Hand",
    desc: "Running purchase orders with vendor funds and Delivery Order tracking.",
  },
  {
    href: "/reports/investments",
    title: "Investments",
    desc: "Current investment and period-wise profit / loss.",
  },
  {
    href: "/reports/investments/ledger",
    title: "Invest Ledger",
    desc: "Investment company ledger of period returns, funds, and discounts.",
  },
  {
    href: "/reports/product",
    title: "Quality Report",
    desc: "Purchase and sale balances by quality class, with unsold stock.",
  },
  {
    href: "/reports/purchase",
    title: "Purchase",
    desc: "Purchase report overview.",
  },
  {
    href: "/reports/sales",
    title: "Sales Engine Report",
    desc: "Purchaser contacts, order in hand, sold volume, and planned sales calls.",
  },
  {
    href: "/reports/transport",
    title: "Transport Engine Report",
    desc: "Dispatch freight, weight diffs, and transport document checklist.",
  },
  {
    href: "/reports/transport/due",
    title: "Transport Due",
    desc: "Outstanding freight balances with transporters.",
  },
  {
    href: "/reports/transport/ledger",
    title: "Transport Ledger",
    desc: "Transporter ledger of dispatches, funds, and discounts.",
  },
  {
    href: "/reports/collection/vendor",
    title: "Vendor Collection",
    desc: "Supplier collection balances and outstanding dues.",
  },
  {
    href: "/reports/vessel",
    title: "Vessel Report",
    desc: "Order, dispatch, closing, and balance quantities by vessel.",
  },
  {
    href: "/reports/vessel/supplied",
    title: "Vessel Supplied",
    desc: "Total, industry, and trader/vendor supplied quantities by vessel.",
  },
  {
    href: "/reports/veg",
    title: "Veg Payment",
    desc: "Fund paid to industry veg contacts.",
  },
  {
    href: "/reports/veg/discount",
    title: "Veg Discount",
    desc: "Discounts received from or paid to industry veg contacts.",
  },
  {
    href: "/reports/veg/ledger",
    title: "Veg Ledger",
    desc: "Monthly industry supply, veg rates, funds, and discounts.",
  },
].sort((a, b) => a.title.localeCompare(b.title));

export default async function ReportsPage() {
  const access = await getCurrentAccess();
  const keys = access.kind === "none" ? [] : access.pageKeys;
  return (
    <div className="page-stack">
      <div className="page-header">
        <h1 className="page-title">Report</h1>
      </div>

      <div className="home-report-grid">
        {reports.map((report) => (
          <LockedLink
            key={report.href}
            href={report.href}
            allowed={canAccessPath(keys, report.href)}
            className="home-report-card"
          >
            <h3 className="home-report-card-title">{report.title}</h3>
            <p className="home-report-card-desc">{report.desc}</p>
            <span className="home-report-card-cta">
              {canAccessPath(keys, report.href) ? "Open report" : "No access"}
            </span>
          </LockedLink>
        ))}
      </div>
    </div>
  );
}
