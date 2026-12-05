"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Modal } from "@/components/Modal";
import type { QualityClassLabel } from "@/lib/domain/format";
import type {
  TcsBasisPeriod,
  TcsCalculationBasis,
} from "@/lib/domain/purchaseRate";

const NewPurchaseOrderForm = dynamic(
  () =>
    import("@/components/NewPurchaseOrderForm").then((m) => ({
      default: m.NewPurchaseOrderForm,
    })),
  { ssr: false },
);

type Option = {
  id: string;
  name: string;
  tcsCalculationBasis?: TcsCalculationBasis | null;
  tcsBasisHistory?: TcsBasisPeriod[] | null;
};

type VesselOpt = {
  id: string;
  vesselName: string;
  qualityClassId: string | null;
  qualityClass: QualityClassLabel | null;
  port: { id: string; name: string } | null;
};

export function CreatePurchaseOrderButton({
  importers,
  vessels,
  suggestedPo,
}: {
  importers: Option[];
  vessels: VesselOpt[];
  suggestedPo: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="btn btn-secondary"
        onClick={() => setOpen(true)}
      >
        New purchase order
      </button>
      <Modal
        open={open}
        title="New purchase order"
        onClose={() => setOpen(false)}
      >
        {open ? (
          <NewPurchaseOrderForm
            importers={importers}
            vessels={vessels}
            suggestedPo={suggestedPo}
            onCancel={() => setOpen(false)}
          />
        ) : null}
      </Modal>
    </>
  );
}
