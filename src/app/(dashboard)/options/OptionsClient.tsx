"use client";

import { FormEvent, useMemo, useState, useTransition } from "react";
import {
  createCityOption,
  createDealingCompanyOption,
  createGovernmentTaxOption,
  createIndirectExpenseOption,
  createOwnerOption,
  createSaleExecutiveOption,
  createSectorOption,
  deleteCityOption,
  deleteDealingCompanyOption,
  deleteGovernmentTaxOption,
  deleteIndirectExpenseOption,
  deleteOwnerOption,
  deleteSaleExecutiveOption,
  deleteSectorOption,
  updateCityOption,
  updateDealingCompanyOption,
  updateGovernmentTaxOption,
  updateIndirectExpenseOption,
  updateOwnerOption,
  updateSaleExecutiveOption,
  updateSectorOption,
} from "@/lib/actions/option-lists";
import {
  createOriginOption,
  createQualityOption,
  deleteOriginOption,
  deleteQualityOption,
  updateOriginOption,
  updateQualityOption,
} from "@/lib/actions/qualities";
import {
  createPortOption,
  deletePortOption,
  updatePortOption,
} from "@/lib/actions/ports";
import { Modal } from "@/components/Modal";
import { capitalizeName } from "@/lib/domain/format";
import { joinPersonName, splitPersonName } from "@/lib/domain/personName";
import { INDIAN_STATES_AND_UTS } from "@/lib/domain/indianStates";
import { EditPasses } from "./EditPasses";
import { PeopleManager, type PeopleRow } from "./PeopleManager";
import type { EditPassRow } from "@/lib/actions/editPasses";
import { MembersAccessReport } from "./MembersAccessReport";
import type { DocumentGroup } from "@/app/(dashboard)/documents/documentEntities";
import {
  categoryMeta,
  type CategoryId,
} from "./optionsCategories";

type PeopleTab = "directory" | "report";

type Opt = { id: string; name: string };
type PortOpt = Opt & { state: string };
type CityOpt = Opt & { state: string };

type SimpleCategoryId = Exclude<CategoryId, "people">;
type ItemMap = {
  origins: Opt[];
  qualities: Opt[];
  ports: PortOpt[];
  saleExecutives: Opt[];
  cities: CityOpt[];
  sectors: Opt[];
  owners: Opt[];
  dealingCompanies: Opt[];
  indirectExpenses: Opt[];
  governmentTaxes: Opt[];
};

export function OptionsClient({
  categoryId,
  origins,
  qualities,
  ports,
  saleExecutives,
  cities,
  sectors,
  people,
  owners,
  dealingCompanies,
  indirectExpenses,
  governmentTaxes,
  documentGroups,
  editPasses,
}: {
  categoryId: CategoryId;
  origins: Opt[];
  qualities: Opt[];
  ports: PortOpt[];
  saleExecutives: Opt[];
  cities: CityOpt[];
  sectors: Opt[];
  people: PeopleRow[];
  owners: Opt[];
  dealingCompanies: Opt[];
  indirectExpenses: Opt[];
  governmentTaxes: Opt[];
  documentGroups: DocumentGroup[];
  editPasses: EditPassRow[];
}) {
  const [items, setItems] = useState<ItemMap>({
    origins,
    qualities,
    ports,
    saleExecutives,
    cities,
    sectors,
    owners,
    dealingCompanies,
    indirectExpenses,
    governmentTaxes,
  });
  const [peopleItems, setPeopleItems] = useState(people);
  const activeId = categoryId;
  const [peopleTab, setPeopleTab] = useState<PeopleTab>("directory");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [lastDraft, setLastDraft] = useState("");
  const [stateDraft, setStateDraft] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [editLastDraft, setEditLastDraft] = useState("");
  const [editStateDraft, setEditStateDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const hasStateColumn = activeId === "ports" || activeId === "cities";
  const isLeadership = activeId === "owners";
  const columnCount = (isLeadership ? 2 : 1) + (hasStateColumn ? 1 : 0) + 1;

  const active = categoryMeta(activeId);
  const listPhrase = active.listPhrase ?? active.label.toLowerCase();

  const filteredOptions = useMemo(() => {
    if (activeId === "people") return [];
    const q = query.trim().toLowerCase();
    const sorted = [...items[activeId]].sort((a, b) => a.name.localeCompare(b.name));
    if (!q) return sorted;
    if (activeId === "ports" || activeId === "cities") {
      return (sorted as PortOpt[]).filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          item.state.toLowerCase().includes(q),
      );
    }
    return sorted.filter((item) => item.name.toLowerCase().includes(q));
  }, [activeId, items, query]);

  function cancelEdit() {
    setEditingId(null);
    setEditDraft("");
    setEditLastDraft("");
    setEditStateDraft("");
  }

  function startEdit(item: Opt | PortOpt | CityOpt) {
    // Defer so the Edit click is not delivered to Update/Cancel, which
    // appear in the same place and would close edit mode immediately.
    window.setTimeout(() => {
      setEditingId(item.id);
      if (activeId === "owners") {
        const person = splitPersonName(item.name);
        setEditDraft(person.firstName);
        setEditLastDraft(person.lastName);
      } else {
        setEditDraft(item.name);
        setEditLastDraft("");
      }
      if (activeId === "ports" || activeId === "cities") {
        setEditStateDraft((item as PortOpt | CityOpt).state);
      } else {
        setEditStateDraft("");
      }
      setError(null);
    }, 0);
  }

  function setCategoryItems<K extends SimpleCategoryId>(
    id: K,
    next: ItemMap[K],
  ) {
    setItems((prev) => ({ ...prev, [id]: next }));
  }

  async function createItem(name: string, role?: string, state?: string) {
    switch (activeId) {
      case "origins":
        return createOriginOption(name);
      case "qualities":
        return createQualityOption(name);
      case "ports":
        if (!state) throw new Error("Port state is required");
        return createPortOption(name, state);
      case "saleExecutives":
        return createSaleExecutiveOption(name);
      case "cities":
        if (!state) throw new Error("State is required");
        return createCityOption(name, state);
      case "sectors":
        return createSectorOption(name);
      case "owners":
        return createOwnerOption(name);
      case "dealingCompanies":
        return createDealingCompanyOption(name);
      case "indirectExpenses":
        return createIndirectExpenseOption(name);
      case "governmentTaxes":
        return createGovernmentTaxOption(name);
      case "people":
        throw new Error("Use Add person");
    }
  }

  async function updateItem(id: string, name: string, role?: string, state?: string) {
    switch (activeId) {
      case "origins":
        return updateOriginOption(id, name);
      case "qualities":
        return updateQualityOption(id, name);
      case "ports":
        if (!state) throw new Error("Port state is required");
        return updatePortOption(id, name, state);
      case "saleExecutives":
        return updateSaleExecutiveOption(id, name);
      case "cities":
        if (!state) throw new Error("State is required");
        return updateCityOption(id, name, state);
      case "sectors":
        return updateSectorOption(id, name);
      case "owners":
        return updateOwnerOption(id, name);
      case "dealingCompanies":
        return updateDealingCompanyOption(id, name);
      case "indirectExpenses":
        return updateIndirectExpenseOption(id, name);
      case "governmentTaxes":
        return updateGovernmentTaxOption(id, name);
      case "people":
        throw new Error("Use Edit on the person row");
    }
  }

  async function deleteItem(id: string) {
    switch (activeId) {
      case "origins":
        return deleteOriginOption(id);
      case "qualities":
        return deleteQualityOption(id);
      case "ports":
        return deletePortOption(id);
      case "saleExecutives":
        return deleteSaleExecutiveOption(id);
      case "cities":
        return deleteCityOption(id);
      case "sectors":
        return deleteSectorOption(id);
      case "owners":
        return deleteOwnerOption(id);
      case "dealingCompanies":
        return deleteDealingCompanyOption(id);
      case "indirectExpenses":
        return deleteIndirectExpenseOption(id);
      case "governmentTaxes":
        return deleteGovernmentTaxOption(id);
      case "people":
        throw new Error("Use Delete on the person row");
    }
  }

  async function onAdd(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const name = isLeadership
      ? capitalizeName(joinPersonName(draft, lastDraft))
      : capitalizeName(draft);
    if (!name || (isLeadership && !splitPersonName(name).lastName)) {
      if (isLeadership) setError("First name and last name are required");
      return;
    }
    const state = capitalizeName(stateDraft);
    if (activeId === "ports" && !state) {
      setError("Port state is required");
      return;
    }
    if (activeId === "cities" && !state) {
      setError("State is required");
      return;
    }

    startTransition(async () => {
      try {
        const { id } = await createItem(name, undefined, state ?? undefined);
        if (activeId === "ports") {
          setCategoryItems(
            "ports",
            [...items.ports, { id, name, state: state! }].sort((a, b) =>
              a.name.localeCompare(b.name),
            ),
          );
        } else if (activeId === "cities") {
          setCategoryItems(
            "cities",
            [...items.cities, { id, name, state: state! }].sort((a, b) =>
              a.name.localeCompare(b.name),
            ),
          );
        } else {
          setCategoryItems(
            activeId as Exclude<SimpleCategoryId, "ports" | "cities">,
            [
              ...items[activeId as Exclude<SimpleCategoryId, "ports" | "cities">],
              { id, name },
            ].sort((a, b) => a.name.localeCompare(b.name)),
          );
        }
        setDraft("");
        setLastDraft("");
        setStateDraft("");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Save failed");
      }
    });
  }

  function saveEdit() {
    if (!editingId) return;
    setError(null);
    const name = isLeadership
      ? capitalizeName(joinPersonName(editDraft, editLastDraft))
      : capitalizeName(editDraft);
    if (!name || (isLeadership && !splitPersonName(name).lastName)) {
      if (isLeadership) setError("First name and last name are required");
      return;
    }
    const state = capitalizeName(editStateDraft);
    if (activeId === "ports" && !state) {
      setError("Port state is required");
      return;
    }
    if (activeId === "cities" && !state) {
      setError("State is required");
      return;
    }

    const id = editingId;
    startTransition(async () => {
      try {
        await updateItem(id, name, undefined, state ?? undefined);
        if (activeId === "ports") {
          setCategoryItems(
            "ports",
            items.ports
              .map((item) =>
                item.id === id ? { ...item, name, state: state! } : item,
              )
              .sort((a, b) => a.name.localeCompare(b.name)),
          );
        } else if (activeId === "cities") {
          setCategoryItems(
            "cities",
            items.cities
              .map((item) =>
                item.id === id ? { ...item, name, state: state! } : item,
              )
              .sort((a, b) => a.name.localeCompare(b.name)),
          );
        } else {
          setCategoryItems(
            activeId as Exclude<SimpleCategoryId, "ports" | "cities">,
            items[activeId as Exclude<SimpleCategoryId, "ports" | "cities">]
              .map((item) => (item.id === id ? { ...item, name } : item))
              .sort((a, b) => a.name.localeCompare(b.name)),
          );
        }
        cancelEdit();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Save failed");
      }
    });
  }

  async function onDelete(item: Opt) {
    if (!confirm(`Delete "${item.name}"?`)) return;
    setError(null);
    startTransition(async () => {
      try {
        await deleteItem(item.id);
        setCategoryItems(
          activeId as SimpleCategoryId,
          items[activeId as SimpleCategoryId].filter((row) => row.id !== item.id),
        );
        if (editingId === item.id) cancelEdit();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Delete failed");
      }
    });
  }

  return (
    <div className="options-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">{active.label}</h1>
        </div>
      </div>

      <Modal open={error !== null} title="Message" onClose={() => setError(null)}>
        <p className="mb-4">{error}</p>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={() => setError(null)}>
            OK
          </button>
        </div>
      </Modal>

      {activeId === "people" && (
        <div className="options-tabs" role="tablist" aria-label="Team Members">
          <button
            type="button"
            role="tab"
            aria-selected={peopleTab === "directory"}
            className={`options-tab${peopleTab === "directory" ? " options-tab-active" : ""}`}
            onClick={() => setPeopleTab("directory")}
          >
            Directory
            <span className="options-tab-count">{peopleItems.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={peopleTab === "report"}
            className={`options-tab${peopleTab === "report" ? " options-tab-active" : ""}`}
            onClick={() => setPeopleTab("report")}
          >
            Members Report
          </button>
        </div>
      )}

      <section className="options-card">
        <div className="options-card-header">
          <div>
            {activeId === "people" ? (
              <p className="options-card-desc">
                {peopleTab === "directory"
                  ? "Manage people, login, and page access."
                  : "Who can use each area — and who still cannot."}
              </p>
            ) : active.description ? (
              <p className="options-card-desc">{active.description}</p>
            ) : null}
          </div>
          <label className="options-search-wrap">
            <span className="sr-only">Search {active.label}</span>
            <input
              type="search"
              className="field-input options-search-input"
              placeholder={`Search ${listPhrase}…`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>

        {activeId === "people" ? (
          peopleTab === "directory" ? (
            <>
              <PeopleManager
                people={peopleItems}
                saleExecutives={items.saleExecutives}
                documentGroups={documentGroups}
                query={query}
                onChange={setPeopleItems}
              />
              <EditPasses
                people={peopleItems}
                documentGroups={documentGroups}
                initialPasses={editPasses}
              />
            </>
          ) : (
            <MembersAccessReport
              people={peopleItems}
              documentGroups={documentGroups}
              query={query}
            />
          )
        ) : (
          <>
        <form onSubmit={onAdd} className="options-toolbar">
          <input
            required
            className="field-input"
            placeholder={isLeadership ? "First name" : active.placeholder}
            aria-label={isLeadership ? "First name" : undefined}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              if (draft.trim()) setDraft(capitalizeName(draft) ?? draft);
            }}
            disabled={pending || editingId != null}
          />
          {isLeadership && (
            <input
              required
              className="field-input"
              placeholder="Last name"
              aria-label="Last name"
              value={lastDraft}
              onChange={(e) => setLastDraft(e.target.value)}
              onBlur={() => {
                if (lastDraft.trim()) {
                  setLastDraft(capitalizeName(lastDraft) ?? lastDraft);
                }
              }}
              disabled={pending || editingId != null}
            />
          )}
          {activeId === "ports" && (
            <select
              required
              className="field-input"
              value={stateDraft}
              onChange={(e) => setStateDraft(e.target.value)}
              disabled={pending || editingId != null}
            >
              <option value="">Select GST state</option>
              {INDIAN_STATES_AND_UTS.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          )}
          {activeId === "cities" && (
            <select
              required
              className="field-input"
              value={stateDraft}
              onChange={(e) => setStateDraft(e.target.value)}
              disabled={pending || editingId != null}
            >
              <option value="">Select state</option>
              {INDIAN_STATES_AND_UTS.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          )}
          <button
            type="submit"
            className="btn"
            disabled={pending || editingId != null}
          >
            Add
          </button>
        </form>

        <div className="table-wrap">
          <div className="table-h-scroll"><table className="data">
            <thead>
              <tr>
                {isLeadership ? (
                  <>
                    <th>First name</th>
                    <th>Last name</th>
                  </>
                ) : (
                  <th>Name</th>
                )}
                {activeId === "ports" && <th>GST state</th>}
                {activeId === "cities" && <th>State</th>}
                <th className="options-actions-col" />
              </tr>
            </thead>
            <tbody>
              {filteredOptions.map((item) => {
                const isEditing = editingId === item.id;
                const stateRow = item as PortOpt | CityOpt;
                return (
                  <tr
                    key={item.id}
                    className={isEditing ? "payment-editing-row" : undefined}
                  >
                    {isEditing ? (
                      <>
                        <td>
                          <input
                            required
                            className="field-input"
                            aria-label={isLeadership ? "First name" : "Name"}
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            onBlur={() => {
                              if (editDraft.trim()) {
                                setEditDraft(capitalizeName(editDraft) ?? editDraft);
                              }
                            }}
                          />
                        </td>
                        {isLeadership && (
                          <td>
                            <input
                              required
                              className="field-input"
                              aria-label="Last name"
                              value={editLastDraft}
                              onChange={(e) => setEditLastDraft(e.target.value)}
                              onBlur={() => {
                                if (editLastDraft.trim()) {
                                  setEditLastDraft(
                                    capitalizeName(editLastDraft) ?? editLastDraft,
                                  );
                                }
                              }}
                            />
                          </td>
                        )}
                        {hasStateColumn && (
                          <td>
                            <select
                              required
                              className="field-input"
                              aria-label={
                                activeId === "ports" ? "GST state" : "State"
                              }
                              value={editStateDraft}
                              onChange={(e) => setEditStateDraft(e.target.value)}
                            >
                              <option value="">
                                {activeId === "ports"
                                  ? "Select GST state"
                                  : "Select state"}
                              </option>
                              {INDIAN_STATES_AND_UTS.map((name) => (
                                <option key={name} value={name}>
                                  {name}
                                </option>
                              ))}
                            </select>
                          </td>
                        )}
                        <td className="space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={saveEdit}
                            disabled={pending}
                          >
                            Update
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={cancelEdit}
                            disabled={pending}
                          >
                            Cancel
                          </button>
                        </td>
                      </>
                    ) : (
                      <>
                        {isLeadership ? (
                          <>
                            <td>{splitPersonName(item.name).firstName}</td>
                            <td>{splitPersonName(item.name).lastName || "—"}</td>
                          </>
                        ) : (
                          <td>{item.name}</td>
                        )}
                        {hasStateColumn && (
                          <td>{stateRow.state || "—"}</td>
                        )}
                        <td className="space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => startEdit(item)}
                            disabled={pending}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => onDelete(item)}
                            disabled={pending}
                          >
                            Delete
                          </button>
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
              {filteredOptions.length === 0 && (
                <tr>
                  <td
                    colSpan={columnCount}
                    className="options-empty"
                  >
                    {query.trim()
                      ? "No matches for your search."
                      : `No ${listPhrase} yet. Add one above.`}
                  </td>
                </tr>
              )}
            </tbody>
          </table></div>
        </div>
          </>
        )}
      </section>
    </div>
  );
}
