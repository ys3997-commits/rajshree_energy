import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * Every exported Server Action is a public POST endpoint. Page-level access
 * (canVisit in the dashboard layout) does not protect these, so each action
 * must call a guard itself. This test fails when a new action forgets one.
 */

const ACTIONS_DIR = path.join(process.cwd(), "src", "lib", "actions");

// Login and logout must stay callable without an existing session.
const UNGUARDED_ALLOWLIST = new Set(["signInWithStaffPassword", "signOutStaff"]);

const GUARD_CALL = /\b(requirePage|requireOwner|requireSignedIn)\s*\(/;

type ActionInfo = { file: string; name: string; guarded: boolean };

function collectActions(): ActionInfo[] {
  const found: ActionInfo[] = [];
  for (const file of readdirSync(ACTIONS_DIR)) {
    if (!file.endsWith(".ts") || file.endsWith(".test.ts")) continue;
    const full = path.join(ACTIONS_DIR, file);
    const text = readFileSync(full, "utf8");
    if (!text.trimStart().startsWith('"use server"')) continue;

    const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    sf.forEachChild((node) => {
      if (!ts.isFunctionDeclaration(node) || !node.name) return;
      const isExported = node.modifiers?.some(
        (m) => m.kind === ts.SyntaxKind.ExportKeyword,
      );
      if (!isExported) return;
      const body = node.body?.getText(sf) ?? "";
      found.push({
        file,
        name: node.name.text,
        guarded: GUARD_CALL.test(body),
      });
    });
  }
  return found;
}

describe("server action authorization", () => {
  const actions = collectActions();

  it("finds the action files", () => {
    expect(actions.length).toBeGreaterThan(200);
  });

  it("every exported action calls a permission guard", () => {
    const unguarded = actions
      .filter((a) => !a.guarded && !UNGUARDED_ALLOWLIST.has(a.name))
      .map((a) => `${a.file} :: ${a.name}`);
    expect(unguarded).toEqual([]);
  });

  it("login and logout are the only intentionally unguarded actions", () => {
    const unguardedNames = actions
      .filter((a) => !a.guarded)
      .map((a) => a.name)
      .sort();
    expect(unguardedNames).toEqual([...UNGUARDED_ALLOWLIST].sort());
  });
});
