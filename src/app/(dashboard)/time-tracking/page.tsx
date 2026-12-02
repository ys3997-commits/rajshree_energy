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
          <p className="page-subtitle">
            {data.canViewAll
              ? "First sign-in and last sign-out of each team member, day by day."
              : "Your first sign-in and last sign-out each day."}
          </p>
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
