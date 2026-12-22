import Link from "next/link";
import { listTransportDebitNoteRows } from "@/lib/actions/transportDebitNote";
import { TransportDebitNoteClient } from "./TransportDebitNoteClient";

export default async function TransportDebitNotePage() {
  const rows = await listTransportDebitNoteRows();

  return (
    <div>
      <div className="page-header">
        <div>
          <p className="page-eyebrow">
            <Link href="/reports">Report</Link>
            <span aria-hidden="true"> · </span>
            Transport
            <span aria-hidden="true"> · </span>
            Transport Debit Note
          </p>
          <h1 className="page-title">Transport Debit Note</h1>
        </div>
      </div>

      <TransportDebitNoteClient initialRows={rows} />
    </div>
  );
}
