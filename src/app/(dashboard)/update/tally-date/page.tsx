import { requirePage } from "@/lib/auth/access";
import { getTallyEntryDate } from "@/lib/actions/tallyEntryDate";
import { TallyEntryDateClient } from "./TallyEntryDateClient";

export default async function TallyEntryDatePage() {
  await requirePage("update-tally-date");
  const savedDate = await getTallyEntryDate();

  return (
    <div className="tally-date-page">
      <div className="tally-date-page-head">
        <p className="page-eyebrow">Update</p>
        <h1 className="page-title">Tally Entry Date</h1>
      </div>
      <TallyEntryDateClient savedDate={savedDate} />
    </div>
  );
}
