"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandMark } from "@/components/BrandMark";
import { LockedLink } from "@/components/LockedLink";
import { canAccessPath } from "@/lib/auth/pages";
import { hasFullPower } from "@/lib/auth/fullPower";
import type { Access } from "@/lib/auth/types";
import {
  DOCUMENT_KIND_LABELS,
  DOCUMENT_LIST_HREF,
  DOCUMENT_MEMBERS_HREF,
  documentHref,
  isDocumentMasterPath,
  type DocumentGroup,
  type DocumentKind,
} from "@/app/(dashboard)/documents/documentEntities";

const masterLinks = [
  { href: DOCUMENT_MEMBERS_HREF, label: "Members" },
  { href: DOCUMENT_LIST_HREF, label: "Documents" },
];

const memberMenus: { kind: DocumentKind; label: string }[] = [
  { kind: "individuals", label: DOCUMENT_KIND_LABELS.individuals },
  { kind: "companies", label: DOCUMENT_KIND_LABELS.companies },
];

export function DocumentsNav({
  access,
  documentGroups,
}: {
  access: Exclude<Access, { kind: "none" }>;
  documentGroups: DocumentGroup[];
}) {
  const pathname = usePathname();
  const allowed = (href: string) =>
    canAccessPath(hasFullPower(access) ? "all" : access.pageKeys, href);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const masterMenuId = useId();
  const individualMenuId = useId();
  const companyMenuId = useId();
  const menuIds: Record<string, string> = {
    master: masterMenuId,
    individuals: individualMenuId,
    companies: companyMenuId,
  };
  const masterActive = isDocumentMasterPath(pathname);

  useEffect(() => {
    setOpenMenu(null);
  }, [pathname]);

  useEffect(() => {
    if (!openMenu) return;

    function onPointerDown(event: MouseEvent) {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenMenu(null);
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenu]);

  return (
    <header className="app-header documents-header">
      <div className="app-header-inner documents-header-inner">
        <Link href="/documents" className="brand" aria-label="Documents home">
          <BrandMark />
          <span className="brand-wordmark">
            Rajshree <span>Documents</span>
          </span>
        </Link>
        <nav ref={navRef} className="app-nav is-open" aria-label="Documents">
          <NavDropdown
            id="master"
            label="Master"
            menuId={menuIds.master}
            open={openMenu === "master"}
            active={masterActive}
            onToggle={() =>
              setOpenMenu((current) => (current === "master" ? null : "master"))
            }
          >
            {masterLinks.map((item) => (
              <LockedLink
                key={item.href}
                href={item.href}
                allowed={allowed(item.href)}
                role="menuitem"
                className={pathname === item.href ? "active" : undefined}
                onClick={() => setOpenMenu(null)}
              >
                {item.label}
              </LockedLink>
            ))}
          </NavDropdown>

          {memberMenus.map((menu) => {
            const group = documentGroups.find((item) => item.kind === menu.kind);
            const members = group?.entities ?? [];
            const active = members.some(
              (entity) => pathname === documentHref(entity),
            );
            return (
              <NavDropdown
                key={menu.kind}
                id={menu.kind}
                label={menu.label}
                menuId={menuIds[menu.kind]}
                open={openMenu === menu.kind}
                active={active}
                onToggle={() =>
                  setOpenMenu((current) =>
                    current === menu.kind ? null : menu.kind,
                  )
                }
              >
                {members.length === 0 ? (
                  <span className="nav-dropdown-empty">No members yet</span>
                ) : (
                  members.map((entity) => (
                    <LockedLink
                      key={`${entity.kind}-${entity.slug}`}
                      href={documentHref(entity)}
                      allowed={allowed(documentHref(entity))}
                      role="menuitem"
                      className={
                        pathname === documentHref(entity) ? "active" : undefined
                      }
                      onClick={() => setOpenMenu(null)}
                    >
                      {entity.label}
                    </LockedLink>
                  ))
                )}
              </NavDropdown>
            );
          })}
        </nav>
        <div className="app-header-user">
          <span className="app-header-who">{access.name}</span>
        </div>
      </div>
    </header>
  );
}

function NavDropdown({
  id,
  label,
  menuId,
  open,
  active,
  onToggle,
  children,
}: {
  id: string;
  label: string;
  menuId: string;
  open: boolean;
  active: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`nav-dropdown${open ? " open" : ""}${active ? " active" : ""}`}
    >
      <button
        type="button"
        id={`${id}-menu`}
        className={`nav-dropdown-trigger${active ? " active" : ""}`}
        aria-expanded={open}
        aria-controls={menuId}
        aria-haspopup="menu"
        onClick={onToggle}
      >
        {label}
        <span className="nav-dropdown-caret" aria-hidden="true" />
      </button>
      <div
        id={menuId}
        className="nav-dropdown-menu"
        role="menu"
        aria-labelledby={`${id}-menu`}
        hidden={!open}
      >
        {children}
      </div>
    </div>
  );
}
