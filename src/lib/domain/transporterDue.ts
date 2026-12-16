import { Decimal } from "@prisma/client/runtime/library";
import { toDecimal, type DecimalLike } from "@/lib/domain/computations";
import { dispatchedAmount } from "@/lib/domain/customerDue";

/** Freight billed to Rajshree: freight PMT × dispatched quantity. */
export function freightBilledAmount(
  freightPerMt: DecimalLike | null | undefined,
  dispatchedQuantity: DecimalLike | null | undefined,
): Decimal {
  return dispatchedAmount(freightPerMt, dispatchedQuantity);
}

/** 1% hold-back on billed freight when computing transporter payable due. */
export const TRANSPORTER_FREIGHT_DUE_FACTOR = new Decimal("0.99");

function computeDue(
  openingDue: DecimalLike | null | undefined,
  freightBilled: DecimalLike,
  paid: DecimalLike,
  received: DecimalLike,
  freightFactor: Decimal,
): Decimal {
  const opening = openingDue == null ? new Decimal(0) : toDecimal(openingDue);
  return opening
    .neg()
    .plus(toDecimal(freightBilled).mul(freightFactor))
    .minus(toDecimal(paid))
    .plus(toDecimal(received))
    .toDecimalPlaces(2);
}

/** Total due: −opening due + total freight − fund paid + fund received. */
export function computeTransporterDue(
  openingDue: DecimalLike | null | undefined,
  freightBilled: DecimalLike,
  paid: DecimalLike,
  received: DecimalLike,
): Decimal {
  return computeDue(openingDue, freightBilled, paid, received, new Decimal(1));
}

/** Transporter due: −opening due + (freight billed × 0.99) − fund paid + fund received. */
export function computeTransporterPayableDue(
  openingDue: DecimalLike | null | undefined,
  freightBilled: DecimalLike,
  paid: DecimalLike,
  received: DecimalLike,
): Decimal {
  return computeDue(
    openingDue,
    freightBilled,
    paid,
    received,
    TRANSPORTER_FREIGHT_DUE_FACTOR,
  );
}

/**
 * Sign used on the transport ledger and transport due report.
 * Payable to the transporter is negative. Advance paid to the transporter is positive.
 */
export function signedTransporterBalance(amountPayable: Decimal): Decimal {
  return amountPayable.neg();
}

export type TransportLedgerHeaderBalances = {
  /** Display sign. With a start date, the balance at that date. */
  openingDue: Decimal;
  /** Display sign. Payable to the transporter is negative. */
  currentDue: Decimal;
  /** Display sign. Payable to the transporter is negative. */
  dueAfterTds: Decimal;
};

/**
 * Display balance. Payable to the transporter is negative.
 * Current due subtracts freight + GST. Due after TDS subtracts freight + GST − TDS.
 * Opening is a credit when positive. Fund paid increases this figure; fund received decreases it.
 */
function displayTransportBalance(
  opening: Decimal,
  freight: Decimal,
  gst: Decimal,
  tds: Decimal,
  paid: Decimal,
  received: Decimal,
  applyTds: boolean,
): Decimal {
  return opening
    .minus(freight)
    .minus(gst)
    .plus(applyTds ? tds : 0)
    .plus(paid)
    .minus(received)
    .toDecimalPlaces(2);
}

/**
 * Header balances shared by Report → Transport → Ledger and Transport Due.
 * Fund paid and discount paid belong in `paid`. Fund received and discount
 * received belong in `received`.
 *
 * Current due = opening − freight − GST on freight + fund paid − fund received.
 * Due after TDS = opening − freight − GST on freight + TDS on freight + fund paid − fund received.
 * With a start date, activity before that date is included in the opening and in both dues.
 */
export function transportLedgerHeaderBalances(input: {
  openingDue: DecimalLike | null | undefined;
  hasStartDate: boolean;
  freightBefore?: DecimalLike;
  gstBefore?: DecimalLike;
  tdsBefore?: DecimalLike;
  paidBefore?: DecimalLike;
  receivedBefore?: DecimalLike;
  freight: DecimalLike;
  gst?: DecimalLike;
  tds?: DecimalLike;
  paid: DecimalLike;
  received: DecimalLike;
}): TransportLedgerHeaderBalances {
  const baseOpening =
    input.openingDue == null ? new Decimal(0) : toDecimal(input.openingDue);
  const freightBefore = toDecimal(input.freightBefore ?? 0);
  const gstBefore = toDecimal(input.gstBefore ?? 0);
  const tdsBefore = toDecimal(input.tdsBefore ?? 0);
  const paidBefore = toDecimal(input.paidBefore ?? 0);
  const receivedBefore = toDecimal(input.receivedBefore ?? 0);
  const freight = freightBefore.plus(toDecimal(input.freight));
  const gst = gstBefore.plus(toDecimal(input.gst ?? 0));
  const tds = tdsBefore.plus(toDecimal(input.tds ?? 0));
  const paid = paidBefore.plus(toDecimal(input.paid));
  const received = receivedBefore.plus(toDecimal(input.received));

  return {
    openingDue: input.hasStartDate
      ? displayTransportBalance(
          baseOpening,
          freightBefore,
          gstBefore,
          tdsBefore,
          paidBefore,
          receivedBefore,
          false,
        )
      : baseOpening.toDecimalPlaces(2),
    currentDue: displayTransportBalance(
      baseOpening,
      freight,
      gst,
      tds,
      paid,
      received,
      false,
    ),
    dueAfterTds: displayTransportBalance(
      baseOpening,
      freight,
      gst,
      tds,
      paid,
      received,
      true,
    ),
  };
}
