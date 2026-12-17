import { getCurrentAccess } from "@/lib/auth/access";
import { hasFullPower } from "@/lib/auth/fullPower";
import {
  listCorrectionSerialOptions,
  listCorrectionTeamMembers,
  listCorrections,
} from "@/lib/actions/corrections";
import { CorrectionClient } from "./CorrectionClient";

export default async function CorrectionsPage() {
  const access = await getCurrentAccess();
  const [serialOptionsByType, teamMembers, initialRows] = await Promise.all([
    listCorrectionSerialOptions(),
    listCorrectionTeamMembers(),
    listCorrections(),
  ]);

  return (
    <CorrectionClient
      serialOptionsByType={serialOptionsByType}
      teamMembers={teamMembers}
      initialRows={initialRows}
      viewer={{
        isAdminOrOwner: hasFullPower(access),
        staffId: access.kind === "staff" ? access.id : null,
      }}
    />
  );
}
