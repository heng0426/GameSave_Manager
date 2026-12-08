import { getCurrentWindow } from "@tauri-apps/api/window";
import { Gamepad2, Minus, Search, Square, X } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { useAppStore } from "../store/useAppStore";

export function TitleBar() {
  const activeTab = useAppStore((s) => s.activeTab);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const setSearchQuery = useAppStore((s) => s.setSearchQuery);
  const minimizeToTray = useAppStore((s) => s.config?.minimize_to_tray ?? false);
  const [version, setVersion] = useState("1.0.0");

  useEffect(() => {
    api
      .getAppInfo()
      .then((info) => setVersion(info.version))
      .catch(() => {});
  }, []);

  const win =
    typeof window !== "undefined" && "__TAURI_INTERNALS__" in window
      ? getCurrentWindow()
      : null;

  const handleClose = () => {
    if (!win) return;
    if (minimizeToTray) {
      void win.hide();
    } else {
      void win.close();
    }
  };

  return (
    <header
      data-tauri-drag-region
      className="flex h-12 shrink-0 items-center justify-between px-4 border-b border-[var(--glass-border)]"
    >
      <div className="flex items-center gap-2.5 pointer-events-none">
        <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--accent)] text-white shadow-sm">
          <Gamepad2 className="h-3.5 w-3.5" />
        </div>
        <span className="text-[13px] font-semibold tracking-tight">GameSave</span>
        <span className="tabular rounded-full bg-[var(--glass-input)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
          V{version}
        </span>
      </div>

      {activeTab === "library" ? (
        <div className="relative w-72 max-w-[40vw]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索游戏"
            className="ios-input h-8 w-full rounded-full pl-8 pr-7 text-[13px]"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              aria-label="清除搜索"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ) : (
        <div data-tauri-drag-region className="flex-1" />
      )}

      <div className="flex items-center gap-1">
        <button
          onClick={() => win?.minimize()}
          className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--glass-hover)] transition-colors"
          aria-label="最小化"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => win?.toggleMaximize()}
          className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--glass-hover)] transition-colors"
          aria-label="最大化"
        >
          <Square className="h-3 w-3" />
        </button>
        <button
          onClick={handleClose}
          className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--danger)] hover:text-white transition-colors"
          aria-label="关闭"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
}
