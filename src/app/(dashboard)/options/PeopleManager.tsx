"use client";

import { FormEvent, useMemo, useState, useTransition, type ReactNode } from "react";
import { createStaff, deleteStaff, updateStaff } from "@/lib/actions/staff";
import {
  BANK_SUB_PAGES,
  BANK_SUB_PAGE_KEYS,
  expandStaffPageKeys,
  MASTER_ENTITY_SUB_PAGES,
  MASTER_ALL_SUB_PAGE_KEYS,
  MASTER_BANK_GROUP,
  MASTER_BANK_SUB_PAGE_KEYS,
  MASTER_OPTIONS_GROUP,
  MASTER_OPTIONS_SUB_PAGE_KEYS,
  orderedPagesTeamAccess,
  PAGE_GROUPS,
  REPORT_ACCESS_ITEMS,
  REPORT_SUB_PAGE_KEYS,
  reportKeysForAccessGroup,
  type ReportAccessGroup,
  TEAM_ACCESS_PAGES,
  GRANTABLE_PAGES,
  UPDATE_SUB_PAGES,
  UPDATE_SUB_PAGE_KEYS,
  DISPATCH_SUB_PAGES,
  DISPATCH_SUB_PAGE_KEYS,
} from "@/lib/auth/pages";
import {
  AGEING_REPORT_PAGE_KEY,
  COLLECTION_ENGINE_PAGE_KEY,
  CUSTOMER_LEDGER_PAGE_KEY,
  isReportExecAll,
  REPORT_EXEC_ALL,
  PURCHASE_ORDERS_PAGE_KEY,
  SALE_ORDERS_PAGE_KEY,
  SALES_ENGINE_PAGE_KEY,
  type ExecScopedReportPage,
} from "@/lib/auth/report-exec-access";
import { Modal } from "@/components/Modal";
import { usernameFromName } from "@/lib/auth/username";
import { capitalizeName } from "@/lib/domain/format";
import { joinPersonName, splitPersonName } from "@/lib/domain/personName";
import {
  documentGroupPageKey,
  documentMemberPageKey,
  documentMenuKeysForGroups,
  isDocumentMenuPageKey,
} from "@/lib/auth/pages";
import type { DocumentGroup } from "@/app/(dashboard)/documents/documentEntities";

export type PeopleRow = {
  id: string;
  name: string;
  role: string | null;
  hasLogin: boolean;
  pageKeys: string[];
  collectionSalesExecs: string[];
  salesEngineSalesExecs: string[];
  saleOrderSalesExecs: string[];
  purchaseOrderSalesExecs: string[];
  ageingReportSalesExecs: string[];
  customerLedgerSalesExecs: string[];
};

type SaleExecutiveOption = { id: string; name: string };

function toggleExecScope(
  current: string[],
  name: string,
  allNames: string[],
): string[] {
  if (isReportExecAll(current)) {
    return allNames.filter((item) => item !== name);
  }
  if (current.includes(name)) {
    return current.filter((item) => item !== name);
  }
  const next = [...current, name];
  if (allNames.length > 0 && allNames.every((item) => next.includes(item))) {
    return [REPORT_EXEC_ALL];
  }
  return next;
}

export function PeopleManager({
  people,
  saleExecutives,
  documentGroups,
  query,
  onChange,
}: {
  people: PeopleRow[];
  saleExecutives: SaleExecutiveOption[];
  documentGroups: DocumentGroup[];
  query: string;
  onChange: (people: PeopleRow[]) => void;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<PeopleRow | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [role, setRole] = useState<"Admin" | "Team">("Team");
  const [password, setPassword] = useState("");
  const [disableLogin, setDisableLogin] = useState(false);
  const [pageKeys, setPageKeys] = useState<string[]>([]);
  const [collectionSalesExecs, setCollectionSalesExecs] = useState<string[]>(
    [],
  );
  const [salesEngineSalesExecs, setSalesEngineSalesExecs] = useState<string[]>(
    [],
  );
  const [saleOrderSalesExecs, setSaleOrderSalesExecs] = useState<string[]>([]);
  const [purchaseOrderSalesExecs, setPurchaseOrderSalesExecs] = useState<string[]>(
    [],
  );
  const [ageingReportSalesExecs, setAgeingReportSalesExecs] = useState<string[]>(
    [],
  );
  const [customerLedgerSalesExecs, setCustomerLedgerSalesExecs] = useState<
    string[]
  >([]);
  const [pagesExpanded, setPagesExpanded] = useState(false);
  const [updateExpanded, setUpdateExpanded] = useState(false);
  const [dispatchExpanded, setDispatchExpanded] = useState(false);
  const [bankExpanded, setBankExpanded] = useState(false);
  const [masterExpanded, setMasterExpanded] = useState(false);
  const [masterBankExpanded, setMasterBankExpanded] = useState(false);
  const [masterOptionsExpanded, setMasterOptionsExpanded] = useState(false);
  const [reportsExpanded, setReportsExpanded] = useState(false);
  const [reportGroupsExpanded, setReportGroupsExpanded] = useState<
    Record<string, boolean>
  >({});
  const [documentsExpanded, setDocumentsExpanded] = useState(false);
  const [documentGroupsExpanded, setDocumentGroupsExpanded] = useState<
    Record<string, boolean>
  >({});

  const documentMenuKeys = useMemo(
    () => documentMenuKeysForGroups(documentGroups),
    [documentGroups],
  );
  const fullPageKeys = useMemo(
    () => [...GRANTABLE_PAGES.map((page) => page.key), ...documentMenuKeys],
    [documentMenuKeys],
  );

  const sortedExecutives = useMemo(
    () => [...saleExecutives].sort((a, b) => a.name.localeCompare(b.name)),
    [saleExecutives],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...people].sort((a, b) => a.name.localeCompare(b.name));
    if (!q) return sorted;
    return sorted.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        (item.role?.toLowerCase().includes(q) ?? false),
    );
  }, [people, query]);

  const admins = filtered.filter(
    (item) => item.role?.trim().toLowerCase() === "admin",
  );
  const team = filtered.filter(
    (item) => item.role?.trim().toLowerCase() !== "admin",
  );

  function openCreate() {
    setEditing(null);
    setFirstName("");
    setLastName("");
    setRole("Team");
    setPassword("");
    setDisableLogin(false);
    setPageKeys([]);
    setCollectionSalesExecs([]);
    setSalesEngineSalesExecs([]);
    setSaleOrderSalesExecs([]);
    setPurchaseOrderSalesExecs([]);
    setAgeingReportSalesExecs([]);
    setCustomerLedgerSalesExecs([]);
    setPagesExpanded(false);
    setUpdateExpanded(false);
    setDispatchExpanded(false);
    setBankExpanded(false);
    setMasterExpanded(false);
    setMasterOptionsExpanded(false);
    setReportsExpanded(false);
    setReportGroupsExpanded({});
    setDocumentsExpanded(false);
    setDocumentGroupsExpanded({});
    setEditorOpen(true);
  }

  function openEdit(item: PeopleRow) {
    setEditing(item);
    const person = splitPersonName(item.name);
    setFirstName(person.firstName);
    setLastName(person.lastName);
    setRole(item.role?.trim().toLowerCase() === "admin" ? "Admin" : "Team");
    setPassword("");
    setDisableLogin(false);
    setPageKeys(expandStaffPageKeys(item.pageKeys));
    const topPageKeys = orderedPagesTeamAccess().map((page) => page.key);
    setPagesExpanded(topPageKeys.some((key) => item.pageKeys.includes(key)));
    setDispatchExpanded(
      DISPATCH_SUB_PAGE_KEYS.some((key) => item.pageKeys.includes(key)) ||
        item.pageKeys.includes("dispatches"),
    );
    setUpdateExpanded(
      UPDATE_SUB_PAGE_KEYS.some((key) => item.pageKeys.includes(key)) ||
        item.pageKeys.includes("update"),
    );
    setBankExpanded(
      BANK_SUB_PAGE_KEYS.some((key) => item.pageKeys.includes(key)) ||
        item.pageKeys.includes("payments"),
    );
    setMasterExpanded(
      MASTER_ALL_SUB_PAGE_KEYS.some((key) => item.pageKeys.includes(key)),
    );
    setMasterBankExpanded(
      MASTER_BANK_SUB_PAGE_KEYS.some((key) => item.pageKeys.includes(key)),
    );
    setMasterOptionsExpanded(
      MASTER_OPTIONS_SUB_PAGE_KEYS.some((key) => item.pageKeys.includes(key)),
    );
    setReportsExpanded(
      REPORT_SUB_PAGE_KEYS.some((key) => item.pageKeys.includes(key)),
    );
    setReportGroupsExpanded(
      Object.fromEntries(
        REPORT_ACCESS_ITEMS.filter((entry) => entry.kind === "group")
          .filter((entry) =>
            entry.pages.some((page) => item.pageKeys.includes(page.key)),
          )
          .map((entry) => [entry.id, true]),
      ),
    );
    setDocumentsExpanded(item.pageKeys.some((key) => isDocumentMenuPageKey(key)));
    setDocumentGroupsExpanded(
      Object.fromEntries(
        documentGroups
          .filter(
            (group) =>
              item.pageKeys.includes(documentGroupPageKey(group.kind)) ||
              group.entities.some((entity) =>
                item.pageKeys.includes(
                  documentMemberPageKey(group.kind, entity.slug),
                ),
              ),
          )
          .map((group) => [group.kind, true]),
      ),
    );
    setCollectionSalesExecs(item.collectionSalesExecs);
    setSalesEngineSalesExecs(item.salesEngineSalesExecs);
    setSaleOrderSalesExecs(item.saleOrderSalesExecs);
    setPurchaseOrderSalesExecs(item.purchaseOrderSalesExecs);
    setAgeingReportSalesExecs(item.ageingReportSalesExecs);
    setCustomerLedgerSalesExecs(item.customerLedgerSalesExecs);
    setEditorOpen(true);
  }

  function closeEditor() {
    setEditorOpen(false);
    setEditing(null);
    setPassword("");
    setDisableLogin(false);
  }

  const pagesTopKeys = orderedPagesTeamAccess().map((page) => page.key);

  function togglePagesParent() {
    const turningOn = !pagesExpanded;
    setPagesExpanded(turningOn);
    if (!turningOn) {
      setPageKeys((current) =>
        current.filter((key) => !pagesTopKeys.includes(key)),
      );
      setSaleOrderSalesExecs([]);
      setPurchaseOrderSalesExecs([]);
    }
  }

  function togglePagesAll() {
    const allOn = pagesTopKeys.every((key) => pageKeys.includes(key));
    setPageKeys((current) => {
      const without = current.filter((key) => !pagesTopKeys.includes(key));
      return allOn ? without : [...without, ...pagesTopKeys];
    });
    if (allOn) {
      setSaleOrderSalesExecs([]);
      setPurchaseOrderSalesExecs([]);
    } else {
      if (!pageKeys.includes(SALE_ORDERS_PAGE_KEY)) {
        setSaleOrderSalesExecs([REPORT_EXEC_ALL]);
      }
      if (!pageKeys.includes(PURCHASE_ORDERS_PAGE_KEY)) {
        setPurchaseOrderSalesExecs([REPORT_EXEC_ALL]);
      }
    }
  }

  const pagesAllOn = pagesTopKeys.every((key) => pageKeys.includes(key));

  function toggleDispatchParent() {
    const turningOn = !dispatchExpanded;
    setDispatchExpanded(turningOn);
    if (!turningOn) {
      setPageKeys((current) =>
        current.filter((key) => !DISPATCH_SUB_PAGE_KEYS.includes(key)),
      );
    }
  }

  function toggleDispatchAll() {
    const allOn = DISPATCH_SUB_PAGE_KEYS.every((key) => pageKeys.includes(key));
    setPageKeys((current) => {
      const without = current.filter((key) => !DISPATCH_SUB_PAGE_KEYS.includes(key));
      return allOn ? without : [...without, ...DISPATCH_SUB_PAGE_KEYS];
    });
  }

  function toggleDispatchSubPage(key: string) {
    const allOn = DISPATCH_SUB_PAGE_KEYS.every((k) => pageKeys.includes(k));
    if (allOn) return;
    setPageKeys((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    );
  }

  const dispatchAllOn = DISPATCH_SUB_PAGE_KEYS.every((key) => pageKeys.includes(key));

  function toggleUpdateParent() {
    const turningOn = !updateExpanded;
    setUpdateExpanded(turningOn);
    if (!turningOn) {
      setPageKeys((current) =>
        current.filter((key) => !UPDATE_SUB_PAGE_KEYS.includes(key)),
      );
    }
  }

  function toggleUpdateAll() {
    const allOn = UPDATE_SUB_PAGE_KEYS.every((key) => pageKeys.includes(key));
    setPageKeys((current) => {
      const without = current.filter((key) => !UPDATE_SUB_PAGE_KEYS.includes(key));
      return allOn ? without : [...without, ...UPDATE_SUB_PAGE_KEYS];
    });
  }

  function toggleUpdateSubPage(key: string) {
    const allOn = UPDATE_SUB_PAGE_KEYS.every((k) => pageKeys.includes(k));
    if (allOn) return;
    setPageKeys((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    );
  }

  const updateAllOn = UPDATE_SUB_PAGE_KEYS.every((key) => pageKeys.includes(key));

  function toggleBankParent() {
    const turningOn = !bankExpanded;
    setBankExpanded(turningOn);
    if (!turningOn) {
      setPageKeys((current) =>
        current.filter((key) => !BANK_SUB_PAGE_KEYS.includes(key)),
      );
    }
  }

  function toggleBankAll() {
    const allOn = BANK_SUB_PAGE_KEYS.every((key) => pageKeys.includes(key));
    setPageKeys((current) => {
      const without = current.filter((key) => !BANK_SUB_PAGE_KEYS.includes(key));
      return allOn ? without : [...without, ...BANK_SUB_PAGE_KEYS];
    });
  }

  function toggleBankSubPage(key: string) {
    const allOn = BANK_SUB_PAGE_KEYS.every((k) => pageKeys.includes(k));
    if (allOn) return;
    setPageKeys((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    );
  }

  const bankAllOn = BANK_SUB_PAGE_KEYS.every((key) => pageKeys.includes(key));

  function toggleMasterParent() {
    const turningOn = !masterExpanded;
    setMasterExpanded(turningOn);
    if (!turningOn) {
      setPageKeys((current) =>
        current.filter((key) => !MASTER_ALL_SUB_PAGE_KEYS.includes(key)),
      );
      setMasterBankExpanded(false);
      setMasterOptionsExpanded(false);
    }
  }

  function toggleMasterAll() {
    const allOn = MASTER_ALL_SUB_PAGE_KEYS.every((key) => pageKeys.includes(key));
    setPageKeys((current) => {
      const without = current.filter((key) => !MASTER_ALL_SUB_PAGE_KEYS.includes(key));
      return allOn ? without : [...without, ...MASTER_ALL_SUB_PAGE_KEYS];
    });
    if (!allOn) {
      setMasterBankExpanded(true);
      setMasterOptionsExpanded(true);
    }
  }

  function toggleMasterSubPage(key: string) {
    const allOn = MASTER_ALL_SUB_PAGE_KEYS.every((k) => pageKeys.includes(k));
    if (allOn) return;
    setPageKeys((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    );
  }

  function toggleMasterBankParent() {
    const turningOn = !masterBankExpanded;
    setMasterBankExpanded(turningOn);
    if (!turningOn) {
      setPageKeys((current) =>
        current.filter((key) => !MASTER_BANK_SUB_PAGE_KEYS.includes(key)),
      );
    }
  }

  function toggleMasterBankAll() {
    const keys = MASTER_BANK_SUB_PAGE_KEYS;
    const allOn = keys.every((key) => pageKeys.includes(key));
    const masterAllOnNow = MASTER_ALL_SUB_PAGE_KEYS.every((key) =>
      pageKeys.includes(key),
    );
    setPageKeys((current) => {
      const without = current.filter((key) => !keys.includes(key));
      return allOn ? without : [...without, ...keys];
    });
    if (!allOn && !masterAllOnNow) {
      setMasterBankExpanded(true);
    }
  }

  function toggleMasterBankSubPage(key: string) {
    const groupAllOn = MASTER_BANK_SUB_PAGE_KEYS.every((k) =>
      pageKeys.includes(k),
    );
    const masterAllOnNow = MASTER_ALL_SUB_PAGE_KEYS.every((k) =>
      pageKeys.includes(k),
    );
    if (groupAllOn || masterAllOnNow) return;
    setPageKeys((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    );
  }

  function toggleMasterOptionsParent() {
    const turningOn = !masterOptionsExpanded;
    setMasterOptionsExpanded(turningOn);
    if (!turningOn) {
      setPageKeys((current) =>
        current.filter((key) => !MASTER_OPTIONS_SUB_PAGE_KEYS.includes(key)),
      );
    }
  }

  function toggleMasterOptionsAll() {
    const keys = MASTER_OPTIONS_SUB_PAGE_KEYS;
    const allOn = keys.every((key) => pageKeys.includes(key));
    const masterAllOnNow = MASTER_ALL_SUB_PAGE_KEYS.every((key) =>
      pageKeys.includes(key),
    );
    setPageKeys((current) => {
      const without = current.filter((key) => !keys.includes(key));
      return allOn ? without : [...without, ...keys];
    });
    if (!allOn && !masterAllOnNow) {
      setMasterOptionsExpanded(true);
    }
  }

  function toggleMasterOptionsSubPage(key: string) {
    const groupAllOn = MASTER_OPTIONS_SUB_PAGE_KEYS.every((k) => pageKeys.includes(k));
    const masterAllOnNow = MASTER_ALL_SUB_PAGE_KEYS.every((k) => pageKeys.includes(k));
    if (groupAllOn || masterAllOnNow) return;
    setPageKeys((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    );
  }

  const masterAllOn = MASTER_ALL_SUB_PAGE_KEYS.every((key) => pageKeys.includes(key));
  const masterBankAllOn = MASTER_BANK_SUB_PAGE_KEYS.every((key) =>
    pageKeys.includes(key),
  );
  const masterOptionsAllOn = MASTER_OPTIONS_SUB_PAGE_KEYS.every((key) =>
    pageKeys.includes(key),
  );
  const documentsCoveredByMaster = pageKeys.includes("documents");

  function documentGroupKeys(group: DocumentGroup) {
    return [
      documentGroupPageKey(group.kind),
      ...group.entities.map((entity) =>
        documentMemberPageKey(group.kind, entity.slug),
      ),
    ];
  }

  function documentGroupAllOn(group: DocumentGroup) {
    if (documentsCoveredByMaster) return true;
    if (pageKeys.includes(documentGroupPageKey(group.kind))) return true;
    if (group.entities.length === 0) return false;
    return group.entities.every((entity) =>
      pageKeys.includes(documentMemberPageKey(group.kind, entity.slug)),
    );
  }

  function toggleDocumentsParent() {
    const turningOn = !documentsExpanded;
    setDocumentsExpanded(turningOn);
    if (!turningOn) {
      setPageKeys((current) =>
        current.filter((key) => !isDocumentMenuPageKey(key)),
      );
      setDocumentGroupsExpanded({});
    }
  }

  function toggleDocumentsAll() {
    if (documentsCoveredByMaster) return;
    const allOn = documentGroups.every((group) => documentGroupAllOn(group));
    setPageKeys((current) => {
      const without = current.filter((key) => !isDocumentMenuPageKey(key));
      return allOn ? without : [...without, ...documentMenuKeys];
    });
    if (!allOn) {
      setDocumentGroupsExpanded(
        Object.fromEntries(documentGroups.map((group) => [group.kind, true])),
      );
    }
  }

  function toggleDocumentGroupParent(kind: string) {
    const turningOn = !documentGroupsExpanded[kind];
    setDocumentGroupsExpanded((current) => ({ ...current, [kind]: turningOn }));
    if (!turningOn) {
      const groupKey = documentGroupPageKey(kind);
      const memberPrefix = `documents-${kind}-`;
      setPageKeys((current) =>
        current.filter((key) => key !== groupKey && !key.startsWith(memberPrefix)),
      );
    }
  }

  function toggleDocumentGroupAll(group: DocumentGroup) {
    if (documentsCoveredByMaster) return;
    const keys = documentGroupKeys(group);
    const allOn = documentGroupAllOn(group);
    setPageKeys((current) => {
      const without = current.filter((key) => !keys.includes(key));
      return allOn ? without : [...without, ...keys];
    });
    if (!allOn) {
      setDocumentGroupsExpanded((current) => ({ ...current, [group.kind]: true }));
    }
  }

  function toggleDocumentMember(kind: string, slug: string) {
    const group = documentGroups.find((item) => item.kind === kind);
    if (!group || documentsCoveredByMaster || documentGroupAllOn(group)) return;
    const key = documentMemberPageKey(kind, slug);
    setPageKeys((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    );
  }

  const documentsAllOn =
    documentGroups.length > 0 &&
    documentGroups.every((group) => documentGroupAllOn(group));

  function applyExecScopeDefault(key: string) {
    if (key === COLLECTION_ENGINE_PAGE_KEY) {
      setCollectionSalesExecs([REPORT_EXEC_ALL]);
    }
    if (key === SALES_ENGINE_PAGE_KEY) {
      setSalesEngineSalesExecs([REPORT_EXEC_ALL]);
    }
    if (key === SALE_ORDERS_PAGE_KEY) {
      setSaleOrderSalesExecs([REPORT_EXEC_ALL]);
    }
    if (key === PURCHASE_ORDERS_PAGE_KEY) {
      setPurchaseOrderSalesExecs([REPORT_EXEC_ALL]);
    }
    if (key === AGEING_REPORT_PAGE_KEY) {
      setAgeingReportSalesExecs([REPORT_EXEC_ALL]);
    }
    if (key === CUSTOMER_LEDGER_PAGE_KEY) {
      setCustomerLedgerSalesExecs([REPORT_EXEC_ALL]);
    }
  }

  function clearExecScope(key: string) {
    if (key === COLLECTION_ENGINE_PAGE_KEY) {
      setCollectionSalesExecs([]);
    }
    if (key === SALES_ENGINE_PAGE_KEY) {
      setSalesEngineSalesExecs([]);
    }
    if (key === SALE_ORDERS_PAGE_KEY) {
      setSaleOrderSalesExecs([]);
    }
    if (key === PURCHASE_ORDERS_PAGE_KEY) {
      setPurchaseOrderSalesExecs([]);
    }
    if (key === AGEING_REPORT_PAGE_KEY) {
      setAgeingReportSalesExecs([]);
    }
    if (key === CUSTOMER_LEDGER_PAGE_KEY) {
      setCustomerLedgerSalesExecs([]);
    }
  }

  function toggleReportsParent() {
    const turningOn = !reportsExpanded;
    setReportsExpanded(turningOn);
    if (!turningOn) {
      setPageKeys((current) =>
        current.filter((key) => !REPORT_SUB_PAGE_KEYS.includes(key)),
      );
      for (const key of REPORT_SUB_PAGE_KEYS) {
        clearExecScope(key);
      }
      setReportGroupsExpanded({});
    }
  }

  function toggleReportsAll() {
    const allOn = REPORT_SUB_PAGE_KEYS.every((key) => pageKeys.includes(key));
    setPageKeys((current) => {
      const without = current.filter((key) => !REPORT_SUB_PAGE_KEYS.includes(key));
      if (allOn) {
        for (const key of REPORT_SUB_PAGE_KEYS) {
          if (current.includes(key)) clearExecScope(key);
        }
        return without;
      }
      for (const key of REPORT_SUB_PAGE_KEYS) {
        if (!current.includes(key)) applyExecScopeDefault(key);
      }
      return [...without, ...REPORT_SUB_PAGE_KEYS];
    });
  }

  function toggleReportGroupParent(group: ReportAccessGroup) {
    const turningOn = !(reportGroupsExpanded[group.id] ?? false);
    setReportGroupsExpanded((current) => ({ ...current, [group.id]: turningOn }));
    if (!turningOn) {
      const keys = reportKeysForAccessGroup(group);
      setPageKeys((current) => current.filter((key) => !keys.includes(key)));
      for (const key of keys) {
        clearExecScope(key);
      }
    }
  }

  function toggleReportGroupAll(group: ReportAccessGroup) {
    const keys = reportKeysForAccessGroup(group);
    const allOn = keys.every((key) => pageKeys.includes(key));
    setPageKeys((current) => {
      const without = current.filter((key) => !keys.includes(key));
      if (allOn) {
        for (const key of keys) {
          if (current.includes(key)) clearExecScope(key);
        }
        return without;
      }
      for (const key of keys) {
        if (!current.includes(key)) applyExecScopeDefault(key);
      }
      return [...new Set([...without, ...keys])];
    });
  }

  function toggleReportSubPage(key: string, parentAllOn: boolean) {
    if (parentAllOn) return;
    const turningOn = !pageKeys.includes(key);
    setPageKeys((current) =>
      turningOn
        ? [...current, key]
        : current.filter((item) => item !== key),
    );
    if (turningOn) {
      applyExecScopeDefault(key);
    } else {
      clearExecScope(key);
    }
  }

  const reportsAllOn = REPORT_SUB_PAGE_KEYS.every((key) => pageKeys.includes(key));

  function renderReportExecScope(key: string) {
    if (key === COLLECTION_ENGINE_PAGE_KEY) {
      return renderExecScope(
        COLLECTION_ENGINE_PAGE_KEY,
        collectionSalesExecs,
        setCollectionSalesExecs,
      );
    }
    if (key === SALES_ENGINE_PAGE_KEY) {
      return renderExecScope(
        SALES_ENGINE_PAGE_KEY,
        salesEngineSalesExecs,
        setSalesEngineSalesExecs,
      );
    }
    if (key === AGEING_REPORT_PAGE_KEY) {
      return renderExecScope(
        AGEING_REPORT_PAGE_KEY,
        ageingReportSalesExecs,
        setAgeingReportSalesExecs,
      );
    }
    if (key === CUSTOMER_LEDGER_PAGE_KEY) {
      return renderExecScope(
        CUSTOMER_LEDGER_PAGE_KEY,
        customerLedgerSalesExecs,
        setCustomerLedgerSalesExecs,
      );
    }
    return null;
  }

  function togglePage(key: string) {
    const turningOn = !pageKeys.includes(key);
    setPageKeys((current) =>
      turningOn
        ? [...current, key]
        : current.filter((item) => item !== key),
    );
    if (key === COLLECTION_ENGINE_PAGE_KEY) {
      setCollectionSalesExecs(turningOn ? [REPORT_EXEC_ALL] : []);
    }
    if (key === SALES_ENGINE_PAGE_KEY) {
      setSalesEngineSalesExecs(turningOn ? [REPORT_EXEC_ALL] : []);
    }
    if (key === SALE_ORDERS_PAGE_KEY) {
      setSaleOrderSalesExecs(turningOn ? [REPORT_EXEC_ALL] : []);
    }
    if (key === PURCHASE_ORDERS_PAGE_KEY) {
      setPurchaseOrderSalesExecs(turningOn ? [REPORT_EXEC_ALL] : []);
    }
    if (key === AGEING_REPORT_PAGE_KEY) {
      setAgeingReportSalesExecs(turningOn ? [REPORT_EXEC_ALL] : []);
    }
    if (key === CUSTOMER_LEDGER_PAGE_KEY) {
      setCustomerLedgerSalesExecs(turningOn ? [REPORT_EXEC_ALL] : []);
    }
  }

  function toggleGroup(group: (typeof PAGE_GROUPS)[number]) {
    const keys = [
      ...TEAM_ACCESS_PAGES.filter((page) => page.group === group).map(
        (page) => page.key,
      ),
      ...(group === "Pages"
        ? [
            ...DISPATCH_SUB_PAGE_KEYS,
            ...UPDATE_SUB_PAGE_KEYS,
            ...BANK_SUB_PAGE_KEYS,
            ...MASTER_ALL_SUB_PAGE_KEYS,
            ...documentMenuKeys,
          ]
        : group === "Reports"
          ? REPORT_SUB_PAGE_KEYS
          : []),
    ];
    const allOn = keys.every((key) => pageKeys.includes(key));
    setPageKeys((current) => {
      if (allOn) {
        if (keys.includes(COLLECTION_ENGINE_PAGE_KEY)) {
          setCollectionSalesExecs([]);
        }
        if (keys.includes(SALES_ENGINE_PAGE_KEY)) {
          setSalesEngineSalesExecs([]);
        }
        if (keys.includes(SALE_ORDERS_PAGE_KEY)) {
          setSaleOrderSalesExecs([]);
        }
        if (keys.includes(PURCHASE_ORDERS_PAGE_KEY)) {
          setPurchaseOrderSalesExecs([]);
        }
        if (keys.includes(AGEING_REPORT_PAGE_KEY)) {
          setAgeingReportSalesExecs([]);
        }
        if (keys.includes(CUSTOMER_LEDGER_PAGE_KEY)) {
          setCustomerLedgerSalesExecs([]);
        }
        if (group === "Pages") {
          setDispatchExpanded(false);
          setUpdateExpanded(false);
          setBankExpanded(false);
          setMasterExpanded(false);
          setMasterOptionsExpanded(false);
          setDocumentsExpanded(false);
          setDocumentGroupsExpanded({});
        }
        if (group === "Reports") {
          setReportsExpanded(false);
          setReportGroupsExpanded({});
        }
        return current.filter((key) => !keys.includes(key));
      }
      const next = [...new Set([...current, ...keys])];
      if (
        keys.includes(COLLECTION_ENGINE_PAGE_KEY) &&
        !current.includes(COLLECTION_ENGINE_PAGE_KEY)
      ) {
        setCollectionSalesExecs([REPORT_EXEC_ALL]);
      }
      if (
        keys.includes(SALES_ENGINE_PAGE_KEY) &&
        !current.includes(SALES_ENGINE_PAGE_KEY)
      ) {
        setSalesEngineSalesExecs([REPORT_EXEC_ALL]);
      }
      if (
        keys.includes(SALE_ORDERS_PAGE_KEY) &&
        !current.includes(SALE_ORDERS_PAGE_KEY)
      ) {
        setSaleOrderSalesExecs([REPORT_EXEC_ALL]);
      }
      if (
        keys.includes(PURCHASE_ORDERS_PAGE_KEY) &&
        !current.includes(PURCHASE_ORDERS_PAGE_KEY)
      ) {
        setPurchaseOrderSalesExecs([REPORT_EXEC_ALL]);
      }
      if (
        keys.includes(AGEING_REPORT_PAGE_KEY) &&
        !current.includes(AGEING_REPORT_PAGE_KEY)
      ) {
        setAgeingReportSalesExecs([REPORT_EXEC_ALL]);
      }
      if (
        keys.includes(CUSTOMER_LEDGER_PAGE_KEY) &&
        !current.includes(CUSTOMER_LEDGER_PAGE_KEY)
      ) {
        setCustomerLedgerSalesExecs([REPORT_EXEC_ALL]);
      }
      if (group === "Pages") {
        setDispatchExpanded(true);
        setUpdateExpanded(true);
        setBankExpanded(true);
        setMasterExpanded(true);
        setMasterOptionsExpanded(true);
        setDocumentsExpanded(true);
        setDocumentGroupsExpanded(
          Object.fromEntries(documentGroups.map((group) => [group.kind, true])),
        );
      }
      if (group === "Reports") {
        setReportsExpanded(true);
        setReportGroupsExpanded(
          Object.fromEntries(
            REPORT_ACCESS_ITEMS.filter((entry) => entry.kind === "group").map(
              (entry) => [entry.id, true],
            ),
          ),
        );
      }
      return next;
    });
  }

  const loginEnabled = Boolean(
    editing ? editing.hasLogin && !disableLogin : password.trim(),
  );
  const showPages = loginEnabled || Boolean(password.trim());

  function renderExecScope(
    pageKey: ExecScopedReportPage,
    scope: string[],
    setScope: (next: string[]) => void,
  ) {
    if (!pageKeys.includes(pageKey)) return null;

    const allNames = sortedExecutives.map((executive) => executive.name);
    const allOn = isReportExecAll(scope);

    return (
      <div className="people-exec-scope">
        <p className="people-exec-heading">Sales executives</p>
        <label className="people-exec-item">
          <input
            type="checkbox"
            checked={allOn}
            onChange={(e) =>
              setScope(e.target.checked ? [REPORT_EXEC_ALL] : [])
            }
          />
          ALL
        </label>
        {sortedExecutives.map((executive) => (
          <label key={executive.id} className="people-exec-item">
            <input
              type="checkbox"
              checked={allOn || scope.includes(executive.name)}
              onChange={() =>
                setScope(toggleExecScope(scope, executive.name, allNames))
              }
            />
            {executive.name}
          </label>
        ))}
        {sortedExecutives.length === 0 && (
          <p className="people-exec-empty">
            No sales executives in Options yet.
          </p>
        )}
      </div>
    );
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const nextName = capitalizeName(joinPersonName(firstName, lastName));
    if (!nextName || !splitPersonName(nextName).lastName) return;
    const nextRole = role;
    const nextPages = nextRole === "Admin" ? fullPageKeys : pageKeys;
    const everyExec = [REPORT_EXEC_ALL];
    const nextCollection = nextRole === "Admin" ? everyExec : collectionSalesExecs;
    const nextSalesEngine = nextRole === "Admin" ? everyExec : salesEngineSalesExecs;
    const nextSaleOrder = nextRole === "Admin" ? everyExec : saleOrderSalesExecs;
    const nextPurchaseOrder = nextRole === "Admin" ? everyExec : purchaseOrderSalesExecs;
    const nextAgeing = nextRole === "Admin" ? everyExec : ageingReportSalesExecs;
    const nextLedger = nextRole === "Admin" ? everyExec : customerLedgerSalesExecs;
    setError(null);

    startTransition(async () => {
      try {
        if (editing) {
          const row = await updateStaff(editing.id, {
            name: nextName,
            role: nextRole,
            password: password.trim() || null,
            pageKeys: nextPages,
            collectionSalesExecs: nextCollection,
            salesEngineSalesExecs: nextSalesEngine,
            saleOrderSalesExecs: nextSaleOrder,
            purchaseOrderSalesExecs: nextPurchaseOrder,
            ageingReportSalesExecs: nextAgeing,
            customerLedgerSalesExecs: nextLedger,
            disableLogin,
          });
          onChange(
            people
              .map((item) => (item.id === editing.id ? toRow(row) : item))
              .sort((a, b) => a.name.localeCompare(b.name)),
          );
        } else {
          const row = await createStaff({
            name: nextName,
            role: nextRole,
            password: password.trim() || null,
            pageKeys: nextPages,
            collectionSalesExecs: nextCollection,
            salesEngineSalesExecs: nextSalesEngine,
            saleOrderSalesExecs: nextSaleOrder,
            purchaseOrderSalesExecs: nextPurchaseOrder,
            ageingReportSalesExecs: nextAgeing,
            customerLedgerSalesExecs: nextLedger,
          });
          onChange(
            [...people, toRow(row)].sort((a, b) => a.name.localeCompare(b.name)),
          );
        }
        closeEditor();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Save failed");
      }
    });
  }

  async function onDelete(item: PeopleRow) {
    if (!confirm(`Delete "${item.name}"?`)) return;
    setError(null);
    startTransition(async () => {
      try {
        await deleteStaff(item.id);
        onChange(people.filter((row) => row.id !== item.id));
        if (editing?.id === item.id) closeEditor();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Delete failed");
      }
    });
  }

  return (
    <>
      <Modal open={error !== null} title="Message" onClose={() => setError(null)}>
        <p className="mb-4">{error}</p>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={() => setError(null)}>
            OK
          </button>
        </div>
      </Modal>

      <div className="options-toolbar">
        <button type="button" className="btn" onClick={openCreate}>
          Add person
        </button>
      </div>

      <PeopleSection title="Admin" people={admins} empty="No admins yet." query={query} pending={pending} onEdit={openEdit} onDelete={onDelete} />
      <PeopleSection title="Team" people={team} empty="No team members yet." query={query} pending={pending} onEdit={openEdit} onDelete={onDelete} />

      <Modal
        open={editorOpen}
        title={editing ? `Edit ${editing.name}` : "Add person"}
        onClose={closeEditor}
        wide
      >
        <form onSubmit={onSubmit} className="people-form">
          <div className="people-name-row">
            <label className="login-field">
              <span>First name</span>
              <input
                required
                className="field-input"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                onBlur={() => {
                  if (firstName.trim()) {
                    setFirstName(capitalizeName(firstName) ?? firstName);
                  }
                }}
              />
            </label>
            <label className="login-field">
              <span>Last name</span>
              <input
                required
                className="field-input"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                onBlur={() => {
                  if (lastName.trim()) {
                    setLastName(capitalizeName(lastName) ?? lastName);
                  }
                }}
              />
            </label>
          </div>
          {usernameFromName(joinPersonName(firstName, lastName)).includes(".") && (
            <p className="login-username-hint">
              Username: {usernameFromName(joinPersonName(firstName, lastName))}
            </p>
          )}
          <label className="login-field">
            <span>Role</span>
            <select
              className="field-input"
              value={role}
              onChange={(e) => setRole(e.target.value === "Admin" ? "Admin" : "Team")}
            >
              <option value="Admin">Admin</option>
              <option value="Team">Team</option>
            </select>
          </label>
          {role === "Admin" && (
            <p className="login-username-hint">
              Admin can open every page and change anything.
            </p>
          )}
          <label className="login-field">
            <span>
              {editing?.hasLogin
                ? "Password (leave blank to keep current)"
                : "Login password (optional)"}
            </span>
            <input
              className="field-input"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                editing?.hasLogin ? "••••••••" : "Set a password to allow login"
              }
              disabled={disableLogin}
            />
          </label>
          {editing?.hasLogin && (
            <label className="people-check-row">
              <input
                type="checkbox"
                checked={disableLogin}
                onChange={(e) => setDisableLogin(e.target.checked)}
              />
              Remove login access
            </label>
          )}

          {showPages && !disableLogin && role === "Team" && (
            <fieldset className="people-pages">
              <legend>Page access</legend>

              <div className="people-access-panels people-access-panels-grid">
                <AccessPanel
                  title="Pages"
                  expanded={pagesExpanded}
                  onToggleExpanded={togglePagesParent}
                  allOn={pagesAllOn}
                  onToggleAll={togglePagesAll}
                >
                  <div className="people-access-simple-grid">
                    {orderedPagesTeamAccess().map((page) => {
                      const scoped =
                        page.key === SALE_ORDERS_PAGE_KEY ||
                        page.key === PURCHASE_ORDERS_PAGE_KEY;
                      return (
                        <div
                          key={page.key}
                          className={scoped ? "people-access-scoped" : undefined}
                        >
                          <AccessCheckbox
                            checked={pageKeys.includes(page.key)}
                            disabled={pagesAllOn}
                            onChange={() => togglePage(page.key)}
                            label={page.label}
                          />
                          {page.key === SALE_ORDERS_PAGE_KEY &&
                            renderExecScope(
                              SALE_ORDERS_PAGE_KEY,
                              saleOrderSalesExecs,
                              setSaleOrderSalesExecs,
                            )}
                          {page.key === PURCHASE_ORDERS_PAGE_KEY &&
                            renderExecScope(
                              PURCHASE_ORDERS_PAGE_KEY,
                              purchaseOrderSalesExecs,
                              setPurchaseOrderSalesExecs,
                            )}
                        </div>
                      );
                    })}
                  </div>
                </AccessPanel>

                <AccessPanel
                  title="Dispatch"
                  expanded={dispatchExpanded}
                  onToggleExpanded={toggleDispatchParent}
                  allOn={dispatchAllOn}
                  onToggleAll={toggleDispatchAll}
                >
                  {DISPATCH_SUB_PAGES.map((subPage) => (
                    <AccessCheckbox
                      key={subPage.key}
                      checked={pageKeys.includes(subPage.key)}
                      disabled={dispatchAllOn}
                      onChange={() => toggleDispatchSubPage(subPage.key)}
                      label={subPage.label}
                    />
                  ))}
                </AccessPanel>

                <AccessPanel
                  title="Update"
                  expanded={updateExpanded}
                  onToggleExpanded={toggleUpdateParent}
                  allOn={updateAllOn}
                  onToggleAll={toggleUpdateAll}
                >
                  {UPDATE_SUB_PAGES.map((subPage) => (
                    <AccessCheckbox
                      key={subPage.key}
                      checked={pageKeys.includes(subPage.key)}
                      disabled={updateAllOn}
                      onChange={() => toggleUpdateSubPage(subPage.key)}
                      label={subPage.label}
                    />
                  ))}
                </AccessPanel>

                <AccessPanel
                  title="Bank"
                  expanded={bankExpanded}
                  onToggleExpanded={toggleBankParent}
                  allOn={bankAllOn}
                  onToggleAll={toggleBankAll}
                >
                  {BANK_SUB_PAGES.map((subPage) => (
                    <AccessCheckbox
                      key={subPage.key}
                      checked={pageKeys.includes(subPage.key)}
                      disabled={bankAllOn}
                      onChange={() => toggleBankSubPage(subPage.key)}
                      label={subPage.label}
                    />
                  ))}
                </AccessPanel>

                <AccessPanel
                  title="Master"
                  expanded={masterExpanded}
                  onToggleExpanded={toggleMasterParent}
                  allOn={masterAllOn}
                  onToggleAll={toggleMasterAll}
                >
                  {MASTER_ENTITY_SUB_PAGES.map((subPage) => (
                    <AccessCheckbox
                      key={subPage.key}
                      checked={pageKeys.includes(subPage.key)}
                      disabled={masterAllOn}
                      onChange={() => toggleMasterSubPage(subPage.key)}
                      label={subPage.label}
                    />
                  ))}
                  <div className="people-access-subpanel">
                    <label className="people-access-subpanel-head">
                      <input
                        type="checkbox"
                        checked={masterBankExpanded}
                        onChange={toggleMasterBankParent}
                      />
                      {MASTER_BANK_GROUP.label}
                    </label>
                    {masterBankExpanded && (
                      <div className="people-access-panel-body-nested">
                        <label className="people-access-all">
                          <input
                            type="checkbox"
                            checked={masterBankAllOn}
                            disabled={masterAllOn}
                            onChange={toggleMasterBankAll}
                          />
                          ALL
                        </label>
                        {MASTER_BANK_GROUP.pages.map((page) => (
                          <AccessCheckbox
                            key={page.key}
                            checked={pageKeys.includes(page.key)}
                            disabled={masterAllOn || masterBankAllOn}
                            onChange={() => toggleMasterBankSubPage(page.key)}
                            label={page.label}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="people-access-subpanel">
                    <label className="people-access-subpanel-head">
                      <input
                        type="checkbox"
                        checked={masterOptionsExpanded}
                        onChange={toggleMasterOptionsParent}
                      />
                      {MASTER_OPTIONS_GROUP.label}
                    </label>
                    {masterOptionsExpanded && (
                      <div className="people-access-panel-body-nested">
                        <label className="people-access-all">
                          <input
                            type="checkbox"
                            checked={masterOptionsAllOn}
                            disabled={masterAllOn}
                            onChange={toggleMasterOptionsAll}
                          />
                          ALL
                        </label>
                        {MASTER_OPTIONS_GROUP.pages.map((page) => (
                          <AccessCheckbox
                            key={page.key}
                            checked={pageKeys.includes(page.key)}
                            disabled={masterAllOn || masterOptionsAllOn}
                            onChange={() => toggleMasterOptionsSubPage(page.key)}
                            label={page.label}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </AccessPanel>

                <AccessPanel
                  title="Documents"
                  expanded={documentsExpanded}
                  onToggleExpanded={toggleDocumentsParent}
                  allOn={documentsAllOn}
                  onToggleAll={toggleDocumentsAll}
                  allDisabled={documentsCoveredByMaster}
                >
                  {documentGroups.map((group) => {
                    const groupAllOn = documentGroupAllOn(group);
                    const groupExpanded =
                      documentGroupsExpanded[group.kind] ?? false;
                    return (
                      <div key={group.kind} className="people-access-subpanel">
                        <label className="people-access-subpanel-head">
                          <input
                            type="checkbox"
                            checked={groupExpanded}
                            onChange={() => toggleDocumentGroupParent(group.kind)}
                          />
                          {group.label}
                        </label>
                        {groupExpanded && (
                          <div className="people-access-panel-body-nested">
                            <label className="people-access-all">
                              <input
                                type="checkbox"
                                checked={groupAllOn}
                                disabled={documentsCoveredByMaster}
                                onChange={() => toggleDocumentGroupAll(group)}
                              />
                              ALL
                            </label>
                            {group.entities.map((entity) => (
                              <AccessCheckbox
                                key={entity.slug}
                                checked={
                                  documentsCoveredByMaster ||
                                  pageKeys.includes(
                                    documentGroupPageKey(group.kind),
                                  ) ||
                                  pageKeys.includes(
                                    documentMemberPageKey(
                                      group.kind,
                                      entity.slug,
                                    ),
                                  )
                                }
                                disabled={
                                  documentsCoveredByMaster || groupAllOn
                                }
                                onChange={() =>
                                  toggleDocumentMember(group.kind, entity.slug)
                                }
                                label={entity.label}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </AccessPanel>

                <AccessPanel
                  title="Reports"
                  className="people-access-panel-span"
                  expanded={reportsExpanded}
                  onToggleExpanded={toggleReportsParent}
                  allOn={reportsAllOn}
                  onToggleAll={toggleReportsAll}
                  action={
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => toggleGroup("Reports")}
                    >
                      {REPORT_SUB_PAGE_KEYS.every((key) =>
                        pageKeys.includes(key),
                      )
                        ? "Clear"
                        : "Select all"}
                    </button>
                  }
                >
                  {REPORT_ACCESS_ITEMS.map((item) => {
                    if (item.kind === "leaf") {
                      return (
                        <AccessCheckbox
                          key={item.key}
                          checked={pageKeys.includes(item.key)}
                          disabled={reportsAllOn}
                          onChange={() =>
                            toggleReportSubPage(item.key, reportsAllOn)
                          }
                          label={item.label}
                        />
                      );
                    }

                    const groupAllOn = item.pages.every((page) =>
                      pageKeys.includes(page.key),
                    );
                    const groupExpanded =
                      reportGroupsExpanded[item.id] ?? false;

                    return (
                      <div key={item.id} className="people-access-subpanel">
                        <label className="people-access-subpanel-head">
                          <input
                            type="checkbox"
                            checked={groupExpanded}
                            onChange={() => toggleReportGroupParent(item)}
                          />
                          {item.label}
                        </label>
                        {groupExpanded && (
                          <div className="people-access-panel-body-nested">
                            <label className="people-access-all">
                              <input
                                type="checkbox"
                                checked={groupAllOn}
                                disabled={reportsAllOn}
                                onChange={() => toggleReportGroupAll(item)}
                              />
                              ALL
                            </label>
                            {item.pages.map((page) => {
                              const scoped =
                                page.key === COLLECTION_ENGINE_PAGE_KEY ||
                                page.key === SALES_ENGINE_PAGE_KEY ||
                                page.key === AGEING_REPORT_PAGE_KEY ||
                                page.key === CUSTOMER_LEDGER_PAGE_KEY;
                              return (
                                <div
                                  key={page.key}
                                  className={
                                    scoped
                                      ? "people-access-report-page people-access-scoped"
                                      : "people-access-report-page"
                                  }
                                >
                                  <AccessCheckbox
                                    checked={pageKeys.includes(page.key)}
                                    disabled={reportsAllOn || groupAllOn}
                                    onChange={() =>
                                      toggleReportSubPage(
                                        page.key,
                                        reportsAllOn || groupAllOn,
                                      )
                                    }
                                    label={page.label}
                                  />
                                  {renderReportExecScope(page.key)}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </AccessPanel>
              </div>
            </fieldset>
          )}

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={closeEditor}
            >
              Cancel
            </button>
            <button type="submit" className="btn" disabled={pending}>
              {editing ? "Update" : "Add"}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}

function AccessCheckbox({
  checked,
  disabled,
  onChange,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <label className="people-access-item">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={onChange}
      />
      {label}
    </label>
  );
}

function AccessPanel({
  title,
  expanded,
  onToggleExpanded,
  allOn,
  onToggleAll,
  allDisabled,
  action,
  className,
  children,
}: {
  title: string;
  expanded: boolean;
  onToggleExpanded: () => void;
  allOn: boolean;
  onToggleAll: () => void;
  allDisabled?: boolean;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={["people-access-panel", className].filter(Boolean).join(" ")}
    >
      <div className="people-access-panel-toolbar">
        <label className="people-access-panel-head">
          <input type="checkbox" checked={expanded} onChange={onToggleExpanded} />
          {title}
        </label>
        {action}
      </div>
      {expanded && (
        <div className="people-access-panel-body">
          <label className="people-access-all">
            <input
              type="checkbox"
              checked={allOn}
              disabled={allDisabled}
              onChange={onToggleAll}
            />
            ALL
          </label>
          {children}
        </div>
      )}
    </div>
  );
}

function PeopleSection({
  title,
  people,
  empty,
  query,
  pending,
  onEdit,
  onDelete,
}: {
  title: string;
  people: PeopleRow[];
  empty: string;
  query: string;
  pending: boolean;
  onEdit: (item: PeopleRow) => void;
  onDelete: (item: PeopleRow) => void;
}) {
  return (
    <section className="people-section">
      <h2 className="people-section-title">{title}</h2>
      <div className="table-wrap">
        <div className="table-h-scroll">
          <table className="data">
            <thead>
              <tr>
                <th>First name</th>
                <th>Last name</th>
                <th>Role</th>
                <th>Username</th>
                <th>Pages</th>
                <th className="options-actions-col" />
              </tr>
            </thead>
            <tbody>
              {people.map((item) => {
                const admin = item.role?.trim().toLowerCase() === "admin";
                return (
                  <tr key={item.id}>
                    <td>{splitPersonName(item.name).firstName}</td>
                    <td>{splitPersonName(item.name).lastName || "—"}</td>
                    <td>{admin ? "Admin" : "Team"}</td>
                    <td>{item.hasLogin ? usernameFromName(item.name) : "—"}</td>
                    <td>{item.hasLogin ? (admin ? "All" : item.pageKeys.length) : "—"}</td>
                    <td className="space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => onEdit(item)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger"
                        onClick={() => onDelete(item)}
                        disabled={pending}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
              {people.length === 0 && (
                <tr>
                  <td colSpan={6} className="options-empty">
                    {query.trim() ? "No matches for your search." : empty}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function toRow(row: {
  id: string;
  name: string;
  role: string | null;
  hasLogin: boolean;
  pageKeys: string[];
  collectionSalesExecs: string[];
  salesEngineSalesExecs: string[];
  saleOrderSalesExecs: string[];
  purchaseOrderSalesExecs: string[];
  ageingReportSalesExecs: string[];
  customerLedgerSalesExecs: string[];
}): PeopleRow {
  return {
    id: row.id,
    name: row.name,
    role: row.role,
    hasLogin: row.hasLogin,
    pageKeys: row.pageKeys,
    collectionSalesExecs: row.collectionSalesExecs,
    salesEngineSalesExecs: row.salesEngineSalesExecs,
    saleOrderSalesExecs: row.saleOrderSalesExecs,
    purchaseOrderSalesExecs: row.purchaseOrderSalesExecs,
    ageingReportSalesExecs: row.ageingReportSalesExecs,
    customerLedgerSalesExecs: row.customerLedgerSalesExecs,
  };
}
