import { requirePage } from "@/lib/auth/access";
import { loadTimeTracking } from "./loadTimeTracking";
import { TimeTrackingClient } from "./TimeTrackingClient";

export default async function TimeTrackingPage() {
  const access = await requirePage("time-tracking");
  const data = await loadTimeTracking(access);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Time Tracking</h1>
        </div>
      </div>

      <TimeTrackingClient
        canViewAll={data.canViewAll}
        selfId={data.selfId}
        members={data.members}
        sessions={data.sessions}
      />
    </div>
  );
}
