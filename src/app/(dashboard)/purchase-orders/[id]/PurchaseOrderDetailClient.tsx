"use client";

import Link from "next/link";
import { FormEvent, useMemo, useState } from "react";
import { OrderType } from "@/generated/prisma";
import {
  completeOpenPurchaseOrder,
  updatePurchaseOrderFields,
} from "@/lib/actions/purchaseOrders";
import { throwIfActionError } from "@/lib/auth/errors";
import { CloseQuantityButton } from "@/components/CloseQuantityButton";
import {
  computeDoRateMinusHandling,
  computePurchaseRateBreakdown,
  DO_CALCULATION_OPTIONS,
  formatTcsCalculationBasis,
  isBlockAmountRequired,
  isDoCalculationAsPer,
  resolveDoRate,
  resolveTcsBasisAsOf,
  tcsSpansForPurchaseOrder,
  type DoCalculationAsPer,
  type TcsBasisPeriod,
  type TcsCalculationBasis,
} from "@/lib/domain/purchaseRate";
import { collectionChangeDate } from "@/lib/domain/collectionFollowUps";
import {
  formatOrderStatusForDisplay,
  formatOrderType,
  formatSaleOrderMt,
  displayOrderBalance,
  formatDateDdMmYyyy,
  formatRateBreakdownLine,
} from "@/lib/domain/format";
import { RateBreakdownFields } from "@/components/RateBreakdownFields";
import { QualityClassSelect } from "@/components/QualityClassSelect";

type DispatchRow = {
  id: string;
  dispatchNumber: string;
  date: string;
  lorryNumber: string;
  weight: string;
  vesselName: string;
  quality: string;
  saleOrderId: string | null;
  salePo: string;
  saleInvoice: string;
  customerName: string;
  basicPrice: string;
  gst: string;
  tcs: string;
  invoiceAmount: string;
  deliveryTerms: string;
  transporterName: string;
  freightPmt: string;
  freightAmount: string;
};

type QualityClassOpt = {
  id: string;
  domestic: boolean;
  origin: { name: string };
  qualityOption: { name: string };
};

type VendorOpt = {
  id: string;
  name: string;
  tcsCalculationBasis?: TcsCalculationBasis | null;
  tcsBasisHistory?: TcsBasisPeriod[] | null;
};

type VesselOpt = {
  id: string;
  label: string;
};

type PurchaseOrderData = {
  id: string;
  poNumber: string;
  orderType: OrderType;
  orderStatus: string;
  orderDate: string | null;
  quantity: string | null;
  dispatchedOrder: string;
  closingQuantity: string | null;
  balanceOrder: string | null;
  rate: string | null;
  finalRate: string | null;
  tcsCalculationBasis: TcsCalculationBasis;
  tcsBasisHistory?: TcsBasisPeriod[] | null;
  latestDispatchDate: string | null;
  doCalculationAsPer: DoCalculationAsPer | null;
  handlingCharge: string | null;
  doRate: string | null;
  blockAmount: string | null;
  qualityClassId: string | null;
  importerId: string;
  importer: { name: string };
  vessel: { id: string; vesselName: string };
  dispatches: DispatchRow[];
};

export function PurchaseOrderDetailClient({
  order,
  qualityClasses,
  vendors,
  vessels,
  canEdit,
}: {
  order: PurchaseOrderData;
  qualityClasses: QualityClassOpt[];
  vendors: VendorOpt[];
  vessels: VesselOpt[];
  canEdit: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [poNumber, setPoNumber] = useState(order.poNumber);
  const [orderDate, setOrderDate] = useState(
    order.orderDate
      ? new Date(order.orderDate).toISOString().slice(0, 10)
      : "",
  );
  const [importerId, setImporterId] = useState(order.importerId);
  const [vesselId, setVesselId] = useState(order.vessel.id);
  const [quantity, setQuantity] = useState(order.quantity ?? "");
  const [rate, setRate] = useState(order.rate ?? "");
  const [doCalculationAsPer, setDoCalculationAsPer] = useState<
    DoCalculationAsPer | ""
  >(
    order.doCalculationAsPer && isDoCalculationAsPer(order.doCalculationAsPer)
      ? order.doCalculationAsPer
      : "",
  );
  const [handlingCharge, setHandlingCharge] = useState(
    order.handlingCharge ?? "",
  );
  const [blockAmount, setBlockAmount] = useState(order.blockAmount ?? "");
  const [qualityClassId, setQualityClassId] = useState(
    order.qualityClassId ?? "",
  );
  const [closingQuantity, setClosingQuantity] = useState(
    order.closingQuantity ?? "",
  );

  const tcsHistory = useMemo(() => {
    const vendor = vendors.find((row) => row.id === importerId);
    if (vendor?.tcsBasisHistory && vendor.tcsBasisHistory.length > 0) {
      return vendor.tcsBasisHistory;
    }
    if (importerId === order.importerId) return order.tcsBasisHistory ?? [];
    return [];
  }, [importerId, order.importerId, order.tcsBasisHistory, vendors]);

  const tcsBasis = useMemo(() => {
    if (tcsHistory.length > 0) {
      return resolveTcsBasisAsOf(
        tcsHistory,
        orderDate,
        order.tcsCalculationBasis,
      );
    }
    if (importerId === order.importerId) return order.tcsCalculationBasis;
    return (
      vendors.find((row) => row.id === importerId)?.tcsCalculationBasis ??
      order.tcsCalculationBasis
    );
  }, [
    importerId,
    order.importerId,
    order.tcsCalculationBasis,
    orderDate,
    tcsHistory,
    vendors,
  ]);

  const tcsSpans = useMemo(() => {
    const throughDate =
      order.orderStatus === "RUNNING"
        ? collectionChangeDate()
        : order.latestDispatchDate || orderDate || collectionChangeDate();
    return tcsSpansForPurchaseOrder({
      history: tcsHistory,
      fallbackBasis: tcsBasis,
      orderDate,
      throughDate,
    });
  }, [order.latestDispatchDate, order.orderStatus, orderDate, tcsBasis, tcsHistory]);

  const rateBreakdown = useMemo(() => {
    if (rate === "") return null;
    return computePurchaseRateBreakdown(rate, tcsBasis);
  }, [rate, tcsBasis]);

  const needsHandling = doCalculationAsPer === "BASIC_MINUS_HANDLING";
  const blockRequired = isBlockAmountRequired(doCalculationAsPer || null);
  const handlingBreakdown = useMemo(() => {
    if (!needsHandling) return null;
    return computeDoRateMinusHandling(rate, handlingCharge);
  }, [needsHandling, rate, handlingCharge]);
  const previewDoRate = useMemo(() => {
    if (!doCalculationAsPer) return null;
    return resolveDoRate(
      doCalculationAsPer,
      rate,
      needsHandling ? handlingCharge : null,
      tcsBasis,
    );
  }, [doCalculationAsPer, rate, needsHandling, handlingCharge, tcsBasis]);

  async function onSave(e: FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    setError(null);
    setMessage(null);

    if (!doCalculationAsPer) {
      setError("Select DO Calculation as per");
      return;
    }
    if (needsHandling && handlingCharge === "") {
      setError("Handling charge is required for this DO calculation");
      return;
    }
    if (blockRequired && blockAmount === "") {
      setError("Block Amount is required for this DO calculation");
      return;
    }

    const doPayload = {
      doCalculationAsPer,
      handlingCharge: needsHandling ? handlingCharge : null,
      blockAmount: blockAmount === "" ? null : blockAmount,
    };

    try {
      if (order.orderType === OrderType.OPEN && !order.quantity) {
        await completeOpenPurchaseOrder(order.id, {
          quantity,
          rate: rate || null,
          qualityClassId: qualityClassId || null,
        });
        throwIfActionError(await updatePurchaseOrderFields(order.id, {
          poNumber,
          orderDate: orderDate || null,
          importerId,
          vesselId,
          closingQuantity: closingQuantity === "" ? null : closingQuantity,
          ...doPayload,
        }));
      } else {
        throwIfActionError(await updatePurchaseOrderFields(order.id, {
          poNumber,
          orderDate: orderDate || null,
          importerId,
          vesselId,
          quantity: quantity || undefined,
          rate: rate === "" ? null : rate,
          qualityClassId: qualityClassId || null,
          closingQuantity: closingQuantity === "" ? null : closingQuantity,
          ...doPayload,
        }));
      }
      setMessage("Purchase order updated.");
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    }
  }

  const canCloseQuantity =
    formatOrderStatusForDisplay(order) === "Running";

  return (
    <div>
      <h1 className="page-title">Purchase order {order.poNumber}</h1>

      {error && <div className="error-box">{error}</div>}
      {message && <div className="success-box">{message}</div>}

      <div className="mb-6 grid max-w-3xl grid-cols-1 gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
        <div>
          <span className="text-neutral-500">Vendor:</span>{" "}
          {order.importer.name}
        </div>
        <div>
          <span className="text-neutral-500">Vessel:</span>{" "}
          {order.vessel.vesselName}
        </div>
        <div>
          <span className="text-neutral-500">Type:</span>{" "}
          {formatOrderType(order.orderType)}
        </div>
        <div>
          <span className="text-neutral-500">Status:</span>{" "}
          {formatOrderStatusForDisplay(order)}
        </div>
        <div>
          <span className="text-neutral-500">Dispatched:</span>{" "}
          {formatSaleOrderMt(order.dispatchedOrder)}
        </div>
        <div>
          <span className="text-neutral-500">Closing:</span>{" "}
          {formatSaleOrderMt(order.closingQuantity)}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span>
            <span className="text-neutral-500">Balance:</span>{" "}
            {formatSaleOrderMt(displayOrderBalance(order))}
          </span>
          {canCloseQuantity && (
            <CloseQuantityButton
              orderId={order.id}
              kind="purchase"
              balanceMt={String(
                displayOrderBalance(order) ?? order.balanceOrder ?? "0",
              )}
            />
          )}
        </div>
      </div>

      <h2 className="mb-3 text-base font-semibold">
        {canEdit
          ? order.orderType === OrderType.OPEN && !order.quantity
            ? "Complete open purchase order"
            : "Edit purchase order fields"
          : "Purchase order fields"}
      </h2>
      <form onSubmit={onSave} className="mb-8 form-grid">
        <label>Purchase Order Number</label>
        <input
          required
          value={poNumber}
          onChange={(e) => setPoNumber(e.target.value)}
          placeholder="PO 0001"
          disabled={!canEdit}
        />
        <label>Order Date</label>
        <input
          type="date"
          value={orderDate}
          onChange={(e) => setOrderDate(e.target.value)}
          disabled={!canEdit}
        />
        <label>Vendor</label>
        {canEdit ? (
          <select
            required
            value={importerId}
            onChange={(e) => setImporterId(e.target.value)}
          >
            <option value="">Select</option>
            {vendors.map((vendor) => (
              <option key={vendor.id} value={vendor.id}>
                {vendor.name}
              </option>
            ))}
          </select>
        ) : (
          <input value={order.importer.name} disabled readOnly />
        )}
        <label>Vessel</label>
        {canEdit ? (
          <select
            required
            value={vesselId}
            onChange={(e) => setVesselId(e.target.value)}
          >
            <option value="">Select</option>
            {vessels.map((vessel) => (
              <option key={vessel.id} value={vessel.id}>
                {vessel.label}
              </option>
            ))}
          </select>
        ) : (
          <input value={order.vessel.vesselName} disabled readOnly />
        )}
        <label>Quantity</label>
        <div className="field-with-unit">
          <input
            required={order.orderType === OrderType.OPEN && !order.quantity}
            type="number"
            step="any"
            min="0"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            disabled={!canEdit}
          />
          <span className="field-unit">MT</span>
        </div>
        <label>Basic Rate</label>
        <div className="field-with-unit field-with-prefix">
          <span className="field-unit">Rs</span>
          <input
            type="number"
            step="0.01"
            min="0"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
            disabled={!canEdit}
          />
        </div>
        <label>TCS Calculation Basis</label>
        {tcsSpans.length > 1 ? (
          <div className="text-sm">
            {tcsSpans.map((span) => {
              const spanBreakdown =
                rate === ""
                  ? null
                  : computePurchaseRateBreakdown(rate, span.basis);
              return (
                <div key={`${span.from}-${span.basis}`} className="mb-2">
                  <div>
                    {formatDateDdMmYyyy(span.from)} —{" "}
                    {formatTcsCalculationBasis(span.basis)}
                  </div>
                  {spanBreakdown ? (
                    <div className="font-medium">
                      {formatRateBreakdownLine(spanBreakdown, {
                        decimals: true,
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-sm">{formatTcsCalculationBasis(tcsBasis)}</div>
        )}
        {tcsSpans.length > 1 ? null : rateBreakdown != null ? (
          <RateBreakdownFields breakdown={rateBreakdown} decimals />
        ) : (
          <>
            <label>Final Rate</label>
            <div className="text-sm text-neutral-600">—</div>
          </>
        )}

        <label>DO Calculation as per</label>
        <select
          required={canEdit}
          value={doCalculationAsPer}
          onChange={(e) =>
            setDoCalculationAsPer(
              (e.target.value || "") as DoCalculationAsPer | "",
            )
          }
          disabled={!canEdit}
        >
          <option value="">Select</option>
          {DO_CALCULATION_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.title}
            </option>
          ))}
        </select>

        {needsHandling && (
          <>
            <label>
              Handling Charge
              {canEdit && <span className="field-required"> *</span>}
            </label>
            <div className="field-with-unit field-with-prefix">
              <span className="field-unit">Rs</span>
              <input
                type="number"
                step="0.01"
                min="0"
                required={canEdit}
                value={handlingCharge}
                onChange={(e) => setHandlingCharge(e.target.value)}
                placeholder="e.g. 350"
                disabled={!canEdit}
              />
            </div>
          </>
        )}

        {doCalculationAsPer && (
          <>
            <label>DO Rate</label>
            <div className="do-calc-preview">
              {needsHandling ? (
                handlingBreakdown ? (
                  <>
                    <div className="do-calc-preview-formula">
                      <span>{handlingBreakdown.basic}</span>
                      <span className="do-calc-op">−</span>
                      <span className="do-calc-paren">
                        ({handlingBreakdown.handling}
                        <span className="do-calc-op">+</span>
                        {handlingBreakdown.handlingGst})
                      </span>
                      <span className="do-calc-op">=</span>
                      <strong className="do-calc-result">
                        {handlingBreakdown.doRate}
                      </strong>
                    </div>
                    <p className="do-calc-preview-hint">
                      Handling GST @ 18% = {handlingBreakdown.handlingGst}
                    </p>
                  </>
                ) : (
                  <p className="do-calc-preview-hint">
                    {order.doRate
                      ? `Saved DO rate: ${order.doRate}`
                      : "Enter basic rate and handling charge to preview DO rate"}
                  </p>
                )
              ) : previewDoRate != null ? (
                <div className="do-calc-preview-formula">
                  <strong className="do-calc-result">{previewDoRate}</strong>
                </div>
              ) : (
                <p className="do-calc-preview-hint">
                  {order.doRate
                    ? `Saved DO rate: ${order.doRate}`
                    : "Enter basic rate to preview DO rate"}
                </p>
              )}
            </div>
          </>
        )}

        <label>
          Block Amount
          {canEdit && blockRequired && (
            <span className="field-required"> *</span>
          )}
        </label>
        <div className="field-with-unit field-with-prefix">
          <span className="field-unit">Rs</span>
          <input
            type="number"
            step="0.01"
            min="0"
            required={canEdit && blockRequired}
            value={blockAmount}
            onChange={(e) => setBlockAmount(e.target.value)}
            placeholder={blockRequired ? "Required" : "Optional"}
            disabled={!canEdit}
          />
        </div>

        <label>Quality Class</label>
        <QualityClassSelect
          value={qualityClassId}
          onChange={setQualityClassId}
          options={qualityClasses}
          disabled={!canEdit}
        />
        <label>Closing Qty</label>
        <div className="field-with-unit">
          <input
            type="number"
            step="any"
            min="0"
            value={closingQuantity}
            onChange={(e) => setClosingQuantity(e.target.value)}
            placeholder="0"
            disabled={!canEdit}
          />
          <span className="field-unit">MT</span>
        </div>
        {canEdit && (
          <>
            <div />
            <button type="submit" className="btn w-fit">
              Save purchase order
            </button>
          </>
        )}
      </form>

      <h2 className="mb-3 text-base font-semibold">Dispatches</h2>
      <div className="table-wrap">
        <div className="table-h-scroll">
          <table className="data">
            <thead>
              <tr>
                <th className="col-wrap-head">
                  Dispatch
                  <br />
                  no
                </th>
                <th>Date</th>
                <th className="col-wrap-head">
                  Lorry
                  <br />
                  no
                </th>
                <th className="num">Weight</th>
                <th className="col-wrap-head">
                  Vessel
                  <br />
                  name
                </th>
                <th>Quality</th>
                <th className="col-wrap-head">
                  SO
                  <br />
                  no
                </th>
                <th className="col-wrap-head">
                  Sale
                  <br />
                  invoice
                </th>
                <th className="col-wrap-head">
                  Customer
                  <br />
                  name
                </th>
                <th className="num col-wrap-head">
                  Basic
                  <br />
                  price
                </th>
                <th className="num">GST</th>
                <th className="num">TCS</th>
                <th className="num col-wrap-head">
                  Invoice
                  <br />
                  Amount
                </th>
                <th className="col-wrap-head">
                  Delivery
                  <br />
                  terms
                </th>
                <th className="col-wrap-head">
                  Transporter
                  <br />
                  name
                </th>
                <th className="num col-wrap-head">
                  Freight
                  <br />
                  PMT
                </th>
                <th className="num col-wrap-head">
                  Freight
                  <br />
                  amount
                </th>
              </tr>
            </thead>
            <tbody>
              {order.dispatches.map((d) => (
                <tr key={d.id}>
                  <td>{d.dispatchNumber}</td>
                  <td>{d.date}</td>
                  <td>{d.lorryNumber}</td>
                  <td className="num">{d.weight}</td>
                  <td>{d.vesselName}</td>
                  <td>{d.quality}</td>
                  <td>
                    {d.saleOrderId ? (
                      <Link href={`/orders/${d.saleOrderId}`} className="font-medium">
                        {d.salePo}
                      </Link>
                    ) : (
                      d.salePo
                    )}
                  </td>
                  <td>{d.saleInvoice}</td>
                  <td>{d.customerName}</td>
                  <td className="num">{d.basicPrice}</td>
                  <td className="num">{d.gst}</td>
                  <td className="num">{d.tcs}</td>
                  <td className="num">{d.invoiceAmount}</td>
                  <td>{d.deliveryTerms}</td>
                  <td>{d.transporterName}</td>
                  <td className="num">{d.freightPmt}</td>
                  <td className="num">{d.freightAmount}</td>
                </tr>
              ))}
              {order.dispatches.length === 0 && (
                <tr>
                  <td colSpan={17}>No dispatches yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
