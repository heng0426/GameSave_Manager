import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const [, , mode, ...args] = process.argv;
if (!mode) {
  console.error("Usage: node scripts/run-cargo.mjs <tauri|cargo> [...args]");
  process.exit(1);
}

const env = {
  ...process.env,
};

const isWin = process.platform === "win32";
const tauriBin = path.join(rootDir, "node_modules", ".bin", isWin ? "tauri.cmd" : "tauri");

const [cmd, spawnArgs] =
  mode === "tauri" && isWin
    ? ["cmd.exe", ["/c", tauriBin, ...args]]
    : [mode === "tauri" ? tauriBin : "cargo", args];

const child = spawn(cmd, spawnArgs, {
  cwd: rootDir,
  env,
  stdio: "inherit",
});

child.on("exit", (code) => process.exit(code ?? 1));
