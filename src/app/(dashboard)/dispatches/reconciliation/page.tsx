import { getCurrentAccess } from "@/lib/auth/access";
import { hasFullPower } from "@/lib/auth/fullPower";
import { ReconciliationListView } from "../ReconciliationListView";
import {
  loadDispatchListData,
  type DispatchSearchParams,
} from "../dispatchListShared";

type SearchParams = Promise<DispatchSearchParams>;

export default async function DispatchReconciliationPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const sp = await searchParams;
  const [data, access] = await Promise.all([
    loadDispatchListData(
      {
        ...sp,
        reconciliationStatus: sp.reconciliationStatus ?? "PENDING",
      },
      { includeCreateForm: false },
    ),
    getCurrentAccess(),
  ]);

  return (
    <div>
      <ReconciliationListView
        data={data as never}
        canResizeColumns={hasFullPower(access)}
      />
    </div>
  );
}
