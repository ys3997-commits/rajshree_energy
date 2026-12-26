import { listDocumentOptions } from "@/lib/actions/option-lists";
import { isDocumentKind } from "../documentEntities";
import { DocumentsMembersMaster } from "../DocumentsMaster";

export default async function DocumentMembersPage() {
  const members = await listDocumentOptions();

  return (
    <DocumentsMembersMaster
      members={members.flatMap((row) =>
        isDocumentKind(row.kind)
          ? [{ id: row.id, name: row.name, kind: row.kind }]
          : [],
      )}
    />
  );
}
