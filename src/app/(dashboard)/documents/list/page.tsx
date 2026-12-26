import { listDocumentEntries } from "@/lib/actions/option-lists";
import { DocumentsListMaster } from "../DocumentsMaster";

export default async function DocumentListPage() {
  const entries = await listDocumentEntries();
  return <DocumentsListMaster entries={entries} />;
}
