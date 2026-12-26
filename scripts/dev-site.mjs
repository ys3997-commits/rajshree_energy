import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
const taskeasyRoot = path.join(root, "taskeasy");
const children = [];

function run(name, cwd, command, args, extraEnv = {}) {
  const child = spawn(command, args, {
    cwd,
    env: { ...process.env, ...extraEnv },
    stdio: "inherit",
    shell: process.platform === "win32" && command !== process.execPath,
  });
  child.on("exit", (code, signal) => {
    if (signal) console.log(`[${name}] stopped (${signal})`);
    else if (code) console.log(`[${name}] exited with code ${code}`);
  });
  children.push(child);
  return child;
}

function shutdown() {
  for (const child of children) {
    if (!child.killed) child.kill("SIGTERM");
  }
}

function runAndWait(cwd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(npmCmd, args, {
      cwd,
      env: process.env,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${args.join(" ")} failed (${code})`));
    });
  });
}

process.on("SIGINT", () => {
  shutdown();
  process.exit(0);
});
process.on("SIGTERM", () => {
  shutdown();
  process.exit(0);
});

async function main() {
  if (!existsSync(path.join(taskeasyRoot, "package.json"))) {
    throw new Error(`Task Easy is missing at ${taskeasyRoot}`);
  }

  console.log("");
  console.log("Open Rajshree Hub: http://localhost:3000");
  console.log("Then choose Yura Books, Task Easy, or Documents.");
  console.log("");

  if (!existsSync(path.join(taskeasyRoot, "node_modules"))) {
    await runAndWait(taskeasyRoot, ["install"]);
  }

  await runAndWait(taskeasyRoot, ["run", "build:shared"]);

  run("site", root, npmCmd, ["run", "dev:site"]);
  run("taskeasy-api", taskeasyRoot, npmCmd, ["run", "dev:api"]);
  const nextBin = path.join(
    taskeasyRoot,
    "node_modules",
    "next",
    "dist",
    "bin",
    "next",
  );
  run(
    "taskeasy",
    path.join(taskeasyRoot, "apps", "web"),
    process.execPath,
    [nextBin, "dev", "--port", "3003"],
    {
      TASKEASY_BASE_PATH: "/taskeasy",
      NEXT_PUBLIC_TASKEASY_BASE_PATH: "/taskeasy",
      NEXT_PUBLIC_HUB_URL: "http://localhost:3000",
      NEXT_PUBLIC_API_URL: "http://localhost:3000/taskeasy-api",
    },
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  shutdown();
  process.exit(1);
});
