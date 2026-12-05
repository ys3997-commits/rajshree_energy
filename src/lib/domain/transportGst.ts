import { Decimal } from "@prisma/client/runtime/library";
import { toDecimal, type DecimalLike } from "@/lib/domain/computations";
import type { GstMethodCode } from "@/lib/domain/transportGstMethod";

export {
  DEFAULT_GST_METHOD,
  GST_METHOD_OPTIONS,
  formatGstMethod,
  normalizeGstMethod,
  resolveGstMethodAsOf,
  type GstMethodCode,
  type GstMethodPeriod,
} from "@/lib/domain/transportGstMethod";

/** GST on FCM transport freight: 18% of billable weight × freight per ton. */
export const TRANSPORT_GST_RATE = new Decimal("0.18");

export type TransportFreightFigures = {
  /** Billable weight × freight per ton, before GST. */
  baseAmount: Decimal | null;
  /** Set for FCM when billable weight and freight per ton are both present. */
  transportGst: Decimal | null;
  /** (billable weight × freight per ton) + transport GST. GST is 0 under RCM. */
  freightAmount: Decimal | null;
  /** RCM with a computable freight base: the GST cell shows a centred "-". */
  rcmDash: boolean;
};

function hasAmount(value: DecimalLike | null | undefined): value is DecimalLike {
  return value != null && value !== "";
}

/**
 * Transport Engine Report freight.
 * `receivingWeight` is the billable weight (unloaded, or loaded when unloaded is missing).
 * RCM: GST is not charged. FCM: GST is 18% of that weight × freight per ton,
 * rounded to two decimals, then added to that base.
 */
export function transportFreightFigures(input: {
  gstMethod: GstMethodCode | null | undefined;
  receivingWeight: DecimalLike | null | undefined;
  freightPerTon: DecimalLike | null | undefined;
}): TransportFreightFigures {
  const empty = {
    baseAmount: null,
    transportGst: null,
    freightAmount: null,
    rcmDash: false,
  };
  if (!hasAmount(input.receivingWeight) || !hasAmount(input.freightPerTon)) {
    return empty;
  }

  const base = toDecimal(input.receivingWeight).mul(toDecimal(input.freightPerTon));
  if (!base.isFinite()) return empty;

  if ((input.gstMethod ?? "RCM") !== "FCM") {
    return {
      baseAmount: base.toDecimalPlaces(2),
      transportGst: null,
      freightAmount: base.toDecimalPlaces(2),
      rcmDash: true,
    };
  }

  const transportGst = base.mul(TRANSPORT_GST_RATE).toDecimalPlaces(2);
  return {
    baseAmount: base.toDecimalPlaces(2),
    transportGst,
    freightAmount: base.plus(transportGst).toDecimalPlaces(2),
    rcmDash: false,
  };
}
