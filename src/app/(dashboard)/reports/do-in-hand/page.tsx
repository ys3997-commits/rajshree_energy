import {
  listDoInHandFunds,
  listDoInHandRunningPurchaseOrders,
} from "@/lib/actions/doInHand";
import { DoInHandClient } from "./DoInHandClient";

export const dynamic = "force-dynamic";

export default async function DoInHandReportPage() {
  const [purchaseOrders, funds] = await Promise.all([
    listDoInHandRunningPurchaseOrders(),
    listDoInHandFunds(),
  ]);

  return (
    <div className="do-in-hand-shell">
      <DoInHandClient purchaseOrders={purchaseOrders} funds={funds} />
    </div>
  );
}
