import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const [flavour, command] = process.argv.slice(2);

if (!["local", "staging", "production"].includes(flavour) || !["dev", "build", "start"].includes(command)) {
  throw new Error("Usage: node scripts/run-with-flavour.mjs <local|staging|production> <dev|build|start>");
}

const envPath = resolve(process.cwd(), "environments", `${flavour}.env`);
const flavourEnv = Object.fromEntries(
  readFileSync(envPath, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => {
      const separator = line.indexOf("=");
      if (separator < 1) throw new Error(`Invalid flavour setting in ${envPath}: ${line}`);
      return [line.slice(0, separator), line.slice(separator + 1)];
    }),
);

const executable = process.platform === "win32" ? "next.cmd" : "next";
const packageBin = resolve(process.cwd(), "node_modules", ".bin", executable);
const workspaceBin = resolve(process.cwd(), "..", "..", "node_modules", ".bin", executable);
const nextBin = existsSync(packageBin) ? packageBin : workspaceBin;
const localRuntimeOverrides = flavour === "production" ? {} : Object.fromEntries(
  ["APP_PORT", "NEXT_PUBLIC_API_BASE_URL"].flatMap((key) => process.env[key] ? [[key, process.env[key]]] : []),
);
const runtimeEnv = { ...flavourEnv, ...localRuntimeOverrides };
const args = command === "dev" || command === "start" ? [command, "-p", runtimeEnv.APP_PORT] : [command];
const result = spawnSync(nextBin, args, {
  cwd: process.cwd(),
  env: { ...process.env, ...runtimeEnv },
  stdio: "inherit",
});

process.exit(result.status ?? 1);
