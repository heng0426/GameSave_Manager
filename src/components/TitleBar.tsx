import { getCurrentWindow } from "@tauri-apps/api/window";
import { Copy, Minus, Search, Square, X } from "lucide-react";
import appIconUrl from "../../src-tauri/icons/128x128.png";
import { useEffect, useMemo, useState } from "react";
import {
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
} from "@/components/liquid-glass/glass-button-group";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { api } from "../lib/api";
import { useAppStore } from "../store/useAppStore";

export function TitleBar() {
  const activeTab = useAppStore((s) => s.activeTab);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const setSearchQuery = useAppStore((s) => s.setSearchQuery);
  const minimizeToTray = useAppStore((s) => s.config?.minimize_to_tray ?? false);
  const [version, setVersion] = useState("1.2.0");
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    api
      .getAppInfo()
      .then((info) => setVersion(info.version))
      .catch(() => {});
  }, []);

  const win = useMemo(
    () =>
      typeof window !== "undefined" && "__TAURI_INTERNALS__" in window
        ? getCurrentWindow()
        : null,
    []
  );

  useEffect(() => {
    if (!win) return;
    void win.isMaximized().then(setMaximized).catch(() => {});
    let unlisten: (() => void) | undefined;
    void win
      .onResized(() => {
        void win.isMaximized().then(setMaximized).catch(() => {});
      })
      .then((fn) => {
        unlisten = fn;
      });
    return () => {
      unlisten?.();
    };
  }, [win]);

  const handleClose = () => {
    if (!win) return;
    if (minimizeToTray) {
      void win.hide();
    } else {
      void win.close();
    }
  };

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[var(--glass-border)] px-4">
      <div
        data-tauri-drag-region
        className="flex h-full flex-1 items-center gap-2.5"
      >
        <img
          src={appIconUrl}
          alt="GameSave"
          draggable={false}
          className="pointer-events-none h-7 w-7 shrink-0 object-contain select-none"
        />
        <span className="pointer-events-none text-[13px] font-semibold tracking-tight">GameSave</span>
        <span className="tabular pointer-events-none rounded-full bg-[var(--glass-input)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
          V{version}
        </span>
      </div>

      {activeTab === "library" && (
        <GlassInput
          size="sm"
          value={searchQuery}
          onValueChange={setSearchQuery}
          start={<Search />}
          placeholder="搜索游戏"
          clearLabel="清除搜索"
          aria-label="搜索游戏"
          className="w-72 max-w-[40vw]"
        />
      )}

      <div className="flex h-full flex-1 items-center justify-end">
        <div data-tauri-drag-region className="h-full flex-1" />
        <GlassButtonGroup size="sm" material="clear" aria-label="窗口控制">
          <GlassButtonGroupItem
            onClick={() => void win?.minimize()}
            aria-label="最小化"
            title="最小化"
            className="px-2.5"
          >
            <Minus />
          </GlassButtonGroupItem>
          <GlassButtonGroupItem
            onClick={() => void win?.toggleMaximize()}
            aria-label={maximized ? "还原" : "最大化"}
            title={maximized ? "还原" : "最大化"}
            className="px-2.5"
          >
            {maximized ? <Copy /> : <Square />}
          </GlassButtonGroupItem>
          <GlassButtonGroupSeparator />
          <GlassButtonGroupItem
            onClick={handleClose}
            aria-label="关闭"
            title="关闭"
            className="px-2.5 text-rose-600 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300"
          >
            <X />
          </GlassButtonGroupItem>
        </GlassButtonGroup>
      </div>
    </header>
  );
}
