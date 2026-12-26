import { redirect } from "next/navigation";
import { HubAppsShell } from "@/components/HubAppsShell";
import { getHubAccess } from "@/lib/hub/access";

export const dynamic = "force-dynamic";

function initialApp(
  value: string | string[] | undefined,
  access: { taskeasy: boolean; books: boolean; documents: boolean },
) {
  const requested = Array.isArray(value) ? value[0] : value;
  if (requested === "books" && access.books) return "books" as const;
  if (requested === "documents" && access.documents) return "documents" as const;
  if (access.taskeasy) return "taskeasy" as const;
  if (access.books) return "books" as const;
  return "documents" as const;
}

export default async function HubPage({
  searchParams,
}: {
  searchParams: Promise<{ app?: string | string[] }>;
}) {
  const access = await getHubAccess();
  if (!access) redirect("/login");
  if (!access.taskeasy && !access.books && !access.documents) redirect("/login");

  const params = await searchParams;
  return (
    <HubAppsShell
      name={access.session.name}
      access={{
        taskeasy: access.taskeasy,
        books: access.books,
        documents: access.documents,
      }}
      initialApp={initialApp(params.app, access)}
    />
  );
}
