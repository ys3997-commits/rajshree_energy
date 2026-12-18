"use client";

import { FormEvent, useMemo, useState, useTransition } from "react";
import type { DocumentGroup } from "@/app/(dashboard)/documents/documentEntities";
import {
  createEditPass,
  revokeEditPass,
  type EditPassRow,
} from "@/lib/actions/editPasses";
import {
  formatIstDateTime,
  formatIstDateTimeLocal,
  pagesOpenToStaff,
  type EditPassStatus,
} from "@/lib/auth/editPass";
import { isAdminRole } from "@/lib/auth/fullPower";
import { staffCanOpenPageKey } from "@/lib/auth/pages";
import type { PeopleRow } from "./PeopleManager";

const STATUS_LABEL: Record<EditPassStatus, string> = {
  active: "Active",
  scheduled: "Scheduled",
  ended: "Ended",
  cancelled: "Cancelled",
  "no-access": "No page access",
};

function displayStatus(pass: EditPassRow, people: PeopleRow[]): EditPassStatus {
  if (pass.status === "cancelled" || pass.status === "ended") return pass.status;
  const person = people.find((item) => item.id === pass.staffId);
  if (!person || !staffCanOpenPageKey(person.pageKeys, pass.pageKey)) {
    return "no-access";
  }
  return pass.status;
}

export function EditPasses({
  people,
  documentGroups,
  initialPasses,
}: {
  people: PeopleRow[];
  documentGroups: DocumentGroup[];
  initialPasses: EditPassRow[];
}) {
  const members = useMemo(
    () =>
      people
        .filter((person) => person.hasLogin && !isAdminRole(person.role))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [people],
  );
  const [passes, setPasses] = useState(initialPasses);
  const [staffId, setStaffId] = useState("");
  const [pageKey, setPageKey] = useState("");
  const [startsAt, setStartsAt] = useState(() =>
    formatIstDateTimeLocal(new Date()),
  );
  const [endsAt, setEndsAt] = useState(() =>
    formatIstDateTimeLocal(new Date(Date.now() + 4 * 60 * 60 * 1000)),
  );
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const pages = useMemo(() => {
    const person = members.find((item) => item.id === staffId);
    if (!person) return [];
    return pagesOpenToStaff(person.pageKeys, documentGroups);
  }, [documentGroups, members, staffId]);

  function onMemberChange(nextId: string) {
    setStaffId(nextId);
    setPageKey("");
    setError(null);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        const next = await createEditPass({
          staffId,
          pageKey,
          startsAt,
          endsAt,
          note,
        });
        setPasses(next);
        setNote("");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not save the pass");
      }
    });
  }

  function onCancel(id: string) {
    setError(null);
    startTransition(async () => {
      try {
        setPasses(await revokeEditPass(id));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not cancel the pass");
      }
    });
  }

  return (
    <section className="options-card edit-pass-card">
      <div className="options-card-header">
        <div>
          <h2 className="options-card-title">Edit passes</h2>
          <p className="options-card-desc">
            Give one person edit permission on one page they can already open,
            from a start time until an end time (India time). Delete stays with
            an admin.
          </p>
        </div>
      </div>

      <form className="edit-pass-form" onSubmit={onSubmit}>
        <label>
          Team member
          <select
            className="field-input"
            value={staffId}
            onChange={(event) => onMemberChange(event.target.value)}
            required
            disabled={pending || members.length === 0}
          >
            <option value="">Select team member</option>
            {members.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Page
          <select
            className="field-input"
            value={pageKey}
            onChange={(event) => setPageKey(event.target.value)}
            required
            disabled={pending || pages.length === 0}
          >
            <option value="">
              {staffId && pages.length === 0
                ? "No pages open for this person"
                : "Select page"}
            </option>
            {pages.map((page) => (
              <option key={page.key} value={page.key}>
                {page.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          From
          <input
            className="field-input"
            type="datetime-local"
            value={startsAt}
            onChange={(event) => setStartsAt(event.target.value)}
            required
            disabled={pending}
          />
        </label>
        <label>
          Until
          <input
            className="field-input"
            type="datetime-local"
            value={endsAt}
            onChange={(event) => setEndsAt(event.target.value)}
            required
            disabled={pending}
          />
        </label>
        <label className="edit-pass-note">
          Note
          <input
            className="field-input"
            value={note}
            maxLength={200}
            placeholder="Optional"
            onChange={(event) => setNote(event.target.value)}
            disabled={pending}
          />
        </label>
        <div className="edit-pass-submit">
          <button className="btn" type="submit" disabled={pending}>
            {pending ? "Saving…" : "Give edit permission"}
          </button>
        </div>
      </form>
      {error ? <p className="edit-pass-error">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Team member</th>
              <th>Page</th>
              <th>From</th>
              <th>Until</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {passes.length === 0 ? (
              <tr>
                <td colSpan={6} className="options-empty">
                  No edit passes yet.
                </td>
              </tr>
            ) : (
              passes.map((pass) => {
                const status = displayStatus(pass, people);
                const canCancel =
                  status === "active" ||
                  status === "scheduled" ||
                  status === "no-access";
                return (
                  <tr key={pass.id}>
                    <td>{pass.staffName}</td>
                    <td>{pass.pageLabel}</td>
                    <td>{formatIstDateTime(new Date(pass.startsAt))}</td>
                    <td>{formatIstDateTime(new Date(pass.endsAt))}</td>
                    <td>{STATUS_LABEL[status]}</td>
                    <td>
                      {canCancel ? (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onCancel(pass.id)}
                          disabled={pending}
                        >
                          Cancel
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
