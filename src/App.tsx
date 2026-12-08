import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Minus, Square, X, Gamepad2 } from "lucide-react";

interface AppInfo {
  name: string;
  version: string;
  platform: string;
}

export default function App() {
  const [info, setInfo] = useState<AppInfo | null>(null);

  useEffect(() => {
    invoke<AppInfo>("get_app_info")
      .then(setInfo)
      .catch(() => setInfo({ name: "GameSave Manager", version: "0.1.0", platform: "preview" }));
  }, []);

  const win = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window ? getCurrentWindow() : null;

  return (
    <div className="glass-surface flex h-screen w-screen flex-col overflow-hidden rounded-xl border border-[var(--glass-border)]">
      <header
        data-tauri-drag-region
        className="flex h-11 shrink-0 items-center justify-between px-4 border-b border-[var(--glass-border)]"
      >
        <div className="flex items-center gap-2 pointer-events-none">
          <Gamepad2 className="h-4 w-4 text-[var(--accent)]" />
          <span className="text-sm font-semibold tracking-tight">{info?.name ?? "GameSave Manager"}</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => win?.minimize()}
            className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            aria-label="最小化"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => win?.toggleMaximize()}
            className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            aria-label="最大化"
          >
            <Square className="h-3 w-3" />
          </button>
          <button
            onClick={() => win?.close()}
            className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-red-500/90 hover:text-white transition-colors"
            aria-label="关闭"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center p-8">
        <div className="glass-card flex flex-col items-center gap-3 rounded-3xl px-10 py-8">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent)] text-white shadow-lg">
            <Gamepad2 className="h-7 w-7" />
          </div>
          <h1 className="text-lg font-semibold">GameSave Manager</h1>
          <span className="rounded-full bg-black/5 dark:bg-white/10 px-3 py-1 text-xs text-[var(--text-secondary)]">
            v{info?.version ?? "0.1.0"} · {info?.platform ?? "loading"}
          </span>
        </div>
      </main>
    </div>
  );
}
