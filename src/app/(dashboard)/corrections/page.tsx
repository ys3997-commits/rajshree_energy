import {
  listCorrectionSerialOptions,
  listCorrections,
} from "@/lib/actions/corrections";
import { CorrectionClient } from "./CorrectionClient";

export default async function CorrectionsPage() {
  const [serialOptionsByType, initialRows] = await Promise.all([
    listCorrectionSerialOptions(),
    listCorrections(),
  ]);

  return (
    <CorrectionClient
      serialOptionsByType={serialOptionsByType}
      initialRows={initialRows}
    />
  );
}
