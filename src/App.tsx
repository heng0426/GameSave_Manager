import { listen } from "@tauri-apps/api/event";
import { useEffect } from "react";
import { GlassToaster } from "@/components/liquid-glass/glass-toast";
import { AddCustomGameModal } from "./components/AddCustomGameModal";
import { ConflictModal } from "./components/ConflictModal";
import { GameDetailDrawer } from "./components/GameDetailDrawer";
import { GameGrid } from "./components/GameGrid";
import { SettingsView } from "./components/SettingsView";
import { Sidebar } from "./components/Sidebar";
import { SyncPanel } from "./components/SyncPanel";
import { TitleBar } from "./components/TitleBar";
import { VaultOnboardingModal } from "./components/VaultOnboardingModal";
import { useAppStore } from "./store/useAppStore";

export default function App() {
  const bootstrap = useAppStore((s) => s.bootstrap);
  const refreshSnapshots = useAppStore((s) => s.refreshSnapshots);
  const refreshGitHub = useAppStore((s) => s.refreshGitHub);
  const showToast = useAppStore((s) => s.showToast);
  const activeTab = useAppStore((s) => s.activeTab);
  const theme = useAppStore((s) => s.config?.theme ?? "system");

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) return;
    let unlistenAuto: (() => void) | null = null;
    let unlistenTray: (() => void) | null = null;

    void listen<{ ok: boolean; message: string }>("auto-backup-event", (ev) => {
      showToast(ev.payload.ok ? "success" : "error", ev.payload.message);
      void refreshSnapshots();
      void refreshGitHub();
    }).then((fn) => {
      unlistenAuto = fn;
    });

    void listen<{ kind: "success" | "error" | "info"; message: string }>(
      "tray-action-event",
      (ev) => {
        showToast(ev.payload.kind, ev.payload.message);
        void refreshSnapshots();
        void refreshGitHub();
      }
    ).then((fn) => {
      unlistenTray = fn;
    });

    return () => {
      unlistenAuto?.();
      unlistenTray?.();
    };
  }, [refreshGitHub, refreshSnapshots, showToast]);

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia("(prefers-color-scheme: dark)");

    const applyTheme = () => {
      const isDark = theme === "dark" || (theme === "system" && media.matches);
      root.classList.toggle("dark", isDark);
      if (theme === "system") {
        root.removeAttribute("data-theme");
      } else {
        root.setAttribute("data-theme", theme);
      }
    };

    applyTheme();
    if (theme === "system") {
      media.addEventListener("change", applyTheme);
      return () => media.removeEventListener("change", applyTheme);
    }
  }, [theme]);

  return (
    <div className="app-ambient-bg relative flex h-screen w-screen flex-col overflow-hidden rounded-xl border border-[var(--glass-border)]">
      <TitleBar />

      <div className="flex flex-1 overflow-hidden">
        <Sidebar />

        <main className="relative flex-1 overflow-hidden">
          {activeTab === "library" && <GameGrid />}
          {activeTab === "sync" && <SyncPanel />}
          {activeTab === "settings" && <SettingsView />}
        </main>
      </div>

      <GameDetailDrawer />
      <ConflictModal />
      <AddCustomGameModal />
      <VaultOnboardingModal />

      <GlassToaster
        side="bottom"
        align="end"
        title="通知"
        aria-label="通知提示"
        labels={{ less: "收起", clear: "清空" }}
      />
    </div>
  );
}
