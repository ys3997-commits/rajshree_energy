"use client";

import { useMemo, useState, type ReactNode } from "react";
import type { DocumentGroup } from "@/app/(dashboard)/documents/documentEntities";
import {
  BANK_SUB_PAGES,
  DISPATCH_SUB_PAGES,
  MASTER_BANK_SUB_PAGES,
  MASTER_ENTITY_SUB_PAGES,
  MASTER_OPTIONS_SUB_PAGES,
  REPORT_ACCESS_ITEMS,
  UPDATE_SUB_PAGES,
  documentGroupPageKey,
  documentMemberPageKey,
  expandStaffPageKeys,
  orderedPagesTeamAccess,
} from "@/lib/auth/pages";
import type { PeopleRow } from "./PeopleManager";

type LeafNode = {
  kind: "leaf";
  id: string;
  key: string;
  label: string;
};

type BranchNode = {
  kind: "branch";
  id: string;
  label: string;
  children: TreeNode[];
};

type TreeNode = LeafNode | BranchNode;

type LeafCoverage = {
  node: LeafNode;
  using: PeopleRow[];
  notUsing: PeopleRow[];
  coveragePct: number;
};

type GapFilter = "all" | "gaps" | "full" | "empty";

function buildAccessTree(documentGroups: DocumentGroup[]): BranchNode[] {
  const pages: TreeNode[] = orderedPagesTeamAccess().map((page) => ({
    kind: "leaf",
    id: page.key,
    key: page.key,
    label: page.label,
  }));

  const update: TreeNode[] = UPDATE_SUB_PAGES.map((page) => ({
    kind: "leaf",
    id: page.key,
    key: page.key,
    label: page.label,
  }));

  const dispatch: TreeNode[] = DISPATCH_SUB_PAGES.map((page) => ({
    kind: "leaf",
    id: page.key,
    key: page.key,
    label: page.label,
  }));

  const bank: TreeNode[] = BANK_SUB_PAGES.map((page) => ({
    kind: "leaf",
    id: page.key,
    key: page.key,
    label: page.label,
  }));

  const masterChildren: TreeNode[] = [
    ...MASTER_ENTITY_SUB_PAGES.map((page) => ({
      kind: "leaf" as const,
      id: page.key,
      key: page.key,
      label: page.label,
    })),
    {
      kind: "branch",
      id: "master-bank",
      label: "Bank",
      children: MASTER_BANK_SUB_PAGES.map((page) => ({
        kind: "leaf" as const,
        id: page.key,
        key: page.key,
        label: page.label,
      })),
    },
    {
      kind: "branch",
      id: "master-options",
      label: "Options",
      children: MASTER_OPTIONS_SUB_PAGES.map((page) => ({
        kind: "leaf" as const,
        id: page.key,
        key: page.key,
        label: page.label,
      })),
    },
  ];

  const reportChildren: TreeNode[] = REPORT_ACCESS_ITEMS.map((item) => {
    if (item.kind === "group") {
      return {
        kind: "branch" as const,
        id: `report-${item.id}`,
        label: item.label,
        children: item.pages.map((page) => ({
          kind: "leaf" as const,
          id: page.key,
          key: page.key,
          label: page.label,
        })),
      };
    }
    return {
      kind: "leaf" as const,
      id: item.key,
      key: item.key,
      label: item.label,
    };
  });

  const documentChildren: TreeNode[] = documentGroups.map((group) => ({
    kind: "branch" as const,
    id: `documents-${group.kind}`,
    label: group.label,
    children: [
      {
        kind: "leaf" as const,
        id: documentGroupPageKey(group.kind),
        key: documentGroupPageKey(group.kind),
        label: "All",
      },
      ...group.entities.map((entity) => ({
        kind: "leaf" as const,
        id: documentMemberPageKey(group.kind, entity.slug),
        key: documentMemberPageKey(group.kind, entity.slug),
        label: entity.label,
      })),
    ],
  }));

  const roots: BranchNode[] = [
    { kind: "branch", id: "pages", label: "Pages", children: pages },
    { kind: "branch", id: "update", label: "Update", children: update },
    { kind: "branch", id: "dispatch", label: "Dispatch", children: dispatch },
    { kind: "branch", id: "bank", label: "Bank", children: bank },
    { kind: "branch", id: "master", label: "Master", children: masterChildren },
    { kind: "branch", id: "reports", label: "Reports", children: reportChildren },
  ];

  if (documentChildren.length > 0) {
    roots.push({
      kind: "branch",
      id: "documents",
      label: "Documents",
      children: documentChildren,
    });
  }

  return roots.filter((root) => root.children.length > 0);
}

function collectLeaves(nodes: TreeNode[]): LeafNode[] {
  const leaves: LeafNode[] = [];
  for (const node of nodes) {
    if (node.kind === "leaf") leaves.push(node);
    else leaves.push(...collectLeaves(node.children));
  }
  return leaves;
}

function personHasFeature(person: PeopleRow, featureKey: string): boolean {
  if (person.role?.trim().toLowerCase() === "admin") return true;
  return expandStaffPageKeys(person.pageKeys).includes(featureKey);
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

function leafPassesFilter(coverage: LeafCoverage, gapFilter: GapFilter): boolean {
  if (gapFilter === "gaps") return coverage.notUsing.length > 0;
  if (gapFilter === "full") return coverage.notUsing.length === 0;
  if (gapFilter === "empty") return coverage.using.length === 0;
  return true;
}

function filterTree(
  nodes: TreeNode[],
  coverageByKey: Map<string, LeafCoverage>,
  gapFilter: GapFilter,
): TreeNode[] {
  const next: TreeNode[] = [];
  for (const node of nodes) {
    if (node.kind === "leaf") {
      const coverage = coverageByKey.get(node.key);
      if (coverage && leafPassesFilter(coverage, gapFilter)) next.push(node);
      continue;
    }
    const children = filterTree(node.children, coverageByKey, gapFilter);
    if (children.length > 0) {
      next.push({ ...node, children });
    }
  }
  return next;
}

function PersonChips({
  people,
  empty,
  gap,
}: {
  people: PeopleRow[];
  empty: string;
  gap?: boolean;
}) {
  if (people.length === 0) {
    return <p className="members-tree-empty">{empty}</p>;
  }
  return (
    <ul className="members-tree-chips">
      {people.map((person) => {
        const admin = person.role?.trim().toLowerCase() === "admin";
        return (
          <li
            key={person.id}
            className={`members-tree-chip${gap ? " members-tree-chip-gap" : ""}${admin ? " members-tree-chip-admin" : ""}${!person.hasLogin ? " members-tree-chip-muted" : ""}`}
            title={person.name}
          >
            {firstName(person.name)}
            {admin ? " · Admin" : ""}
            {!person.hasLogin ? " · no login" : ""}
          </li>
        );
      })}
    </ul>
  );
}

function TreeBranch({
  node,
  isOpen,
  onToggle,
  coverageByKey,
  isLast,
}: {
  node: TreeNode;
  isOpen: (id: string, fallback: boolean) => boolean;
  onToggle: (id: string, fallback: boolean) => void;
  coverageByKey: Map<string, LeafCoverage>;
  isLast: boolean;
}) {
  if (node.kind === "leaf") {
    const coverage = coverageByKey.get(node.key);
    if (!coverage) return null;
    const open = isOpen(node.id, false);

    return (
      <li className={`members-tree-item${isLast ? " members-tree-item-last" : ""}`}>
        <div className="members-tree-row members-tree-row-leaf">
          <span className="members-tree-guide" aria-hidden />
          <button
            type="button"
            className="members-tree-toggle"
            aria-expanded={open}
            onClick={() => onToggle(node.id, false)}
          >
            <span className="members-tree-caret" aria-hidden>
              {open ? "▾" : "▸"}
            </span>
            <span className="members-tree-label">{node.label}</span>
            <span className="members-tree-badge">
              {coverage.using.length} using · {coverage.notUsing.length} not
            </span>
            <span
              className="members-tree-meter"
              aria-label={`${coverage.coveragePct}% coverage`}
            >
              <span
                className="members-tree-meter-fill"
                style={{ width: `${coverage.coveragePct}%` }}
              />
              <span className="members-tree-meter-text">
                {coverage.coveragePct}%
              </span>
            </span>
          </button>
        </div>
        {open && (
          <div className="members-tree-leaf-body">
            <div className="members-tree-split">
              <div className="members-tree-side members-tree-side-using">
                <h4 className="members-tree-side-title">Using</h4>
                <PersonChips
                  people={coverage.using}
                  empty="Nobody has this yet"
                />
              </div>
              <div className="members-tree-side members-tree-side-gap">
                <h4 className="members-tree-side-title">Not using</h4>
                <PersonChips
                  people={coverage.notUsing}
                  empty="Everyone is covered"
                  gap
                />
              </div>
            </div>
          </div>
        )}
      </li>
    );
  }

  const open = isOpen(node.id, true);
  const leafCount = collectLeaves(node.children).length;

  return (
    <li className={`members-tree-item${isLast ? " members-tree-item-last" : ""}`}>
      <div className="members-tree-row members-tree-row-branch">
        <span className="members-tree-guide" aria-hidden />
        <button
          type="button"
          className="members-tree-toggle"
          aria-expanded={open}
          onClick={() => onToggle(node.id, true)}
        >
          <span className="members-tree-caret" aria-hidden>
            {open ? "▾" : "▸"}
          </span>
          <span className="members-tree-label members-tree-label-branch">
            {node.label}
          </span>
          <span className="members-tree-badge">
            {leafCount} item{leafCount === 1 ? "" : "s"}
          </span>
        </button>
      </div>
      {open && (
        <ul className="members-tree-children">
          {node.children.map((child, index) => (
            <TreeBranch
              key={child.id}
              node={child}
              isOpen={isOpen}
              onToggle={onToggle}
              coverageByKey={coverageByKey}
              isLast={index === node.children.length - 1}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

function MemberTree({
  person,
  roots,
  isOpen,
  onToggle,
  isLast,
}: {
  person: PeopleRow;
  roots: BranchNode[];
  isOpen: (id: string, fallback: boolean) => boolean;
  onToggle: (id: string, fallback: boolean) => void;
  isLast: boolean;
}) {
  const isAdmin = person.role?.trim().toLowerCase() === "admin";
  const rootId = `member-${person.id}`;
  const open = isOpen(rootId, false);

  const leaves = collectLeaves(roots);
  const usingCount = isAdmin
    ? leaves.length
    : leaves.filter((leaf) => personHasFeature(person, leaf.key)).length;
  const notUsingCount = leaves.length - usingCount;
  const pct =
    leaves.length === 0 ? 0 : Math.round((usingCount / leaves.length) * 100);

  return (
    <li className={`members-tree-item${isLast ? " members-tree-item-last" : ""}`}>
      <div className="members-tree-row members-tree-row-branch">
        <span className="members-tree-guide" aria-hidden />
        <button
          type="button"
          className="members-tree-toggle"
          aria-expanded={open}
          onClick={() => onToggle(rootId, false)}
        >
          <span className="members-tree-caret" aria-hidden>
            {open ? "▾" : "▸"}
          </span>
          <span className="members-tree-label members-tree-label-branch">
            {person.name}
          </span>
          <span className="members-tree-badge">
            {isAdmin
              ? "Admin · full access"
              : `${usingCount} using · ${notUsingCount} not`}
            {!person.hasLogin ? " · no login" : ""}
          </span>
          {!isAdmin && (
            <span className="members-tree-meter" aria-label={`${pct}% access`}>
              <span
                className="members-tree-meter-fill"
                style={{ width: `${pct}%` }}
              />
              <span className="members-tree-meter-text">{pct}%</span>
            </span>
          )}
        </button>
      </div>
      {open &&
        (isAdmin ? (
          <p className="members-tree-empty members-tree-leaf-body">
            Admins receive full access to every feature.
          </p>
        ) : (
          <ul className="members-tree-children">
            {roots.map((child, index) => (
              <MemberStatusBranch
                key={`${person.id}-${child.id}`}
                node={child}
                person={person}
                personId={person.id}
                isOpen={isOpen}
                onToggle={onToggle}
                isLast={index === roots.length - 1}
              />
            ))}
          </ul>
        ))}
    </li>
  );
}

function MemberStatusBranch({
  node,
  person,
  personId,
  isOpen,
  onToggle,
  isLast,
}: {
  node: TreeNode;
  person: PeopleRow;
  personId: string;
  isOpen: (id: string, fallback: boolean) => boolean;
  onToggle: (id: string, fallback: boolean) => void;
  isLast: boolean;
}) {
  if (node.kind === "leaf") {
    const using = personHasFeature(person, node.key);
    return (
      <li className={`members-tree-item${isLast ? " members-tree-item-last" : ""}`}>
        <div className="members-tree-row members-tree-row-leaf">
          <span className="members-tree-guide" aria-hidden />
          <div className="members-tree-toggle members-tree-toggle-static">
            <span className="members-tree-caret members-tree-caret-dot" aria-hidden>
              •
            </span>
            <span className="members-tree-label">{node.label}</span>
            <span
              className={`members-tree-status${using ? " members-tree-status-using" : " members-tree-status-gap"}`}
            >
              {using ? "Using" : "Not using"}
            </span>
          </div>
        </div>
      </li>
    );
  }

  const branchKey = `${personId}-${node.id}`;
  const open = isOpen(branchKey, true);
  return (
    <li className={`members-tree-item${isLast ? " members-tree-item-last" : ""}`}>
      <div className="members-tree-row members-tree-row-branch">
        <span className="members-tree-guide" aria-hidden />
        <button
          type="button"
          className="members-tree-toggle"
          aria-expanded={open}
          onClick={() => onToggle(branchKey, true)}
        >
          <span className="members-tree-caret" aria-hidden>
            {open ? "▾" : "▸"}
          </span>
          <span className="members-tree-label members-tree-label-branch">
            {node.label}
          </span>
        </button>
      </div>
      {open && (
        <ul className="members-tree-children">
          {node.children.map((child, index) => (
            <MemberStatusBranch
              key={`${personId}-${child.id}`}
              node={child}
              person={person}
              personId={personId}
              isOpen={isOpen}
              onToggle={onToggle}
              isLast={index === node.children.length - 1}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export function MembersAccessReport({
  people,
  documentGroups,
  query,
}: {
  people: PeopleRow[];
  documentGroups: DocumentGroup[];
  query: string;
}) {
  const [mode, setMode] = useState<"by-feature" | "by-member">("by-feature");
  const [gapFilter, setGapFilter] = useState<GapFilter>("all");
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({});

  const roots = useMemo(
    () => buildAccessTree(documentGroups),
    [documentGroups],
  );

  const allLeaves = useMemo(() => collectLeaves(roots), [roots]);

  const filteredPeople = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...people].sort((a, b) => a.name.localeCompare(b.name));
    if (!q) return sorted;
    return sorted.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        (item.role?.trim().toLowerCase().includes(q) ?? false),
    );
  }, [people, query]);

  const teamMembers = useMemo(
    () =>
      filteredPeople.filter(
        (person) => person.role?.trim().toLowerCase() !== "admin",
      ),
    [filteredPeople],
  );

  const admins = useMemo(
    () =>
      filteredPeople.filter(
        (person) => person.role?.trim().toLowerCase() === "admin",
      ),
    [filteredPeople],
  );

  const coverageByKey = useMemo(() => {
    const map = new Map<string, LeafCoverage>();
    const denom = Math.max(teamMembers.length + admins.length, 1);
    for (const leaf of allLeaves) {
      const using = filteredPeople.filter((person) =>
        personHasFeature(person, leaf.key),
      );
      const notUsing = teamMembers.filter(
        (person) => !personHasFeature(person, leaf.key),
      );
      map.set(leaf.key, {
        node: leaf,
        using,
        notUsing,
        coveragePct: Math.round((using.length / denom) * 100),
      });
    }
    return map;
  }, [admins.length, allLeaves, filteredPeople, teamMembers]);

  const filteredRoots = useMemo(
    () => filterTree(roots, coverageByKey, gapFilter) as BranchNode[],
    [coverageByKey, gapFilter, roots],
  );

  const filteredMembers = useMemo(() => {
    return filteredPeople.filter((person) => {
      const isAdmin = person.role?.trim().toLowerCase() === "admin";
      if (isAdmin) {
        if (gapFilter === "gaps" || gapFilter === "empty") return false;
        return true;
      }
      const usingCount = allLeaves.filter((leaf) =>
        personHasFeature(person, leaf.key),
      ).length;
      const notUsingCount = allLeaves.length - usingCount;
      if (gapFilter === "gaps") return notUsingCount > 0;
      if (gapFilter === "full") return notUsingCount === 0;
      if (gapFilter === "empty") return usingCount === 0;
      return true;
    });
  }, [allLeaves, filteredPeople, gapFilter]);

  const stats = useMemo(() => {
    const withLogin = filteredPeople.filter((person) => person.hasLogin).length;
    const coveredFeatures = allLeaves.filter((leaf) =>
      filteredPeople.some((person) => personHasFeature(person, leaf.key)),
    ).length;
    return {
      total: filteredPeople.length,
      admins: admins.length,
      team: teamMembers.length,
      withLogin,
      noLogin: filteredPeople.length - withLogin,
      coveredFeatures,
      featureCount: allLeaves.length,
    };
  }, [admins.length, allLeaves, filteredPeople, teamMembers.length]);

  function isOpen(id: string, fallback: boolean): boolean {
    return openIds[id] ?? fallback;
  }

  function toggle(id: string, fallback: boolean) {
    setOpenIds((prev) => ({
      ...prev,
      [id]: !(prev[id] ?? fallback),
    }));
  }

  function expandAll() {
    const next: Record<string, boolean> = {};
    function walk(nodes: TreeNode[], prefix = "") {
      for (const node of nodes) {
        const id = prefix ? `${prefix}-${node.id}` : node.id;
        next[id] = true;
        if (node.kind === "branch") walk(node.children, prefix);
        // Also open leaf detail panels in feature view.
        if (!prefix && node.kind === "leaf") next[node.id] = true;
      }
    }
    walk(roots);
    for (const person of filteredPeople) {
      next[`member-${person.id}`] = true;
      walk(roots, person.id);
    }
    setOpenIds(next);
  }

  function collapseAll() {
    const next: Record<string, boolean> = {};
    function walk(nodes: TreeNode[], prefix = "") {
      for (const node of nodes) {
        const id = prefix ? `${prefix}-${node.id}` : node.id;
        next[id] = false;
        if (node.kind === "branch") walk(node.children, prefix);
        if (!prefix && node.kind === "leaf") next[node.id] = false;
      }
    }
    walk(roots);
    for (const person of filteredPeople) {
      next[`member-${person.id}`] = false;
      walk(roots, person.id);
    }
    setOpenIds(next);
  }

  if (filteredPeople.length === 0) {
    return (
      <div className="members-report">
        <p className="options-empty">
          {query.trim()
            ? "No matches for your search."
            : "No team members yet. Add people in Directory."}
        </p>
      </div>
    );
  }

  let treeBody: ReactNode;
  if (mode === "by-feature") {
    treeBody =
      filteredRoots.length === 0 ? (
        <p className="options-empty">No features match this filter.</p>
      ) : (
        <ul className="members-tree">
          {filteredRoots.map((root, index) => (
            <TreeBranch
              key={root.id}
              node={root}
              isOpen={isOpen}
              onToggle={toggle}
              coverageByKey={coverageByKey}
              isLast={index === filteredRoots.length - 1}
            />
          ))}
        </ul>
      );
  } else {
    treeBody =
      filteredMembers.length === 0 ? (
        <p className="options-empty">No members match this filter.</p>
      ) : (
        <ul className="members-tree">
          {filteredMembers.map((person, index) => (
            <MemberTree
              key={person.id}
              person={person}
              roots={roots}
              isOpen={isOpen}
              onToggle={toggle}
              isLast={index === filteredMembers.length - 1}
            />
          ))}
        </ul>
      );
  }

  return (
    <div className="members-report">
      <div className="members-report-intro">
        <div>
          <h2 className="members-report-title">Access coverage</h2>
          <p className="members-report-desc">
            Browse access as a tree — expand any branch to see who is using it
            and who is not.
          </p>
        </div>
        <div className="members-report-modes" role="tablist" aria-label="Report view">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "by-feature"}
            className={`members-report-mode${mode === "by-feature" ? " members-report-mode-active" : ""}`}
            onClick={() => setMode("by-feature")}
          >
            By feature
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "by-member"}
            className={`members-report-mode${mode === "by-member" ? " members-report-mode-active" : ""}`}
            onClick={() => setMode("by-member")}
          >
            By member
          </button>
        </div>
      </div>

      <div className="members-report-stats" aria-label="Summary">
        <div className="members-report-stat">
          <span className="members-report-stat-value">{stats.total}</span>
          <span className="members-report-stat-label">People</span>
        </div>
        <div className="members-report-stat">
          <span className="members-report-stat-value">{stats.withLogin}</span>
          <span className="members-report-stat-label">Login on</span>
        </div>
        <div className="members-report-stat members-report-stat-warn">
          <span className="members-report-stat-value">{stats.noLogin}</span>
          <span className="members-report-stat-label">No login</span>
        </div>
        <div className="members-report-stat">
          <span className="members-report-stat-value">{stats.admins}</span>
          <span className="members-report-stat-label">Admins</span>
        </div>
        <div className="members-report-stat">
          <span className="members-report-stat-value">{stats.team}</span>
          <span className="members-report-stat-label">Team</span>
        </div>
        <div className="members-report-stat members-report-stat-accent">
          <span className="members-report-stat-value">
            {stats.featureCount === 0
              ? "—"
              : `${stats.coveredFeatures}/${stats.featureCount}`}
          </span>
          <span className="members-report-stat-label">Features covered</span>
        </div>
      </div>

      <div className="members-report-toolbar">
        <div className="members-report-filters" role="group" aria-label="Filter coverage">
          {(
            [
              ["all", "All"],
              ["gaps", "Has gaps"],
              ["full", "Fully covered"],
              ["empty", "Nobody using"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={`members-report-filter${gapFilter === value ? " members-report-filter-active" : ""}`}
              onClick={() => setGapFilter(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="members-report-tree-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={expandAll}>
            Expand all
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={collapseAll}>
            Collapse all
          </button>
        </div>
      </div>

      <div className="members-tree-panel">{treeBody}</div>
    </div>
  );
}
