import type { DocumentGroup } from "@/app/(dashboard)/documents/documentEntities";
import {
  activeEditPassForPath,
  formatIstDateTime,
  labelForPageKey,
  type EditPassWindow,
} from "@/lib/auth/editPass";

export function EditPassBanner({
  pathname,
  passes,
  documentGroups,
}: {
  pathname: string;
  passes: EditPassWindow[];
  documentGroups: DocumentGroup[];
}) {
  const pass = activeEditPassForPath(passes, pathname);
  if (!pass) return null;
  const until = formatIstDateTime(new Date(pass.endsAt));
  const page = labelForPageKey(pass.pageKey, documentGroups);
  return (
    <p className="edit-pass-banner">
      You can edit {page} until {until}.
    </p>
  );
}
