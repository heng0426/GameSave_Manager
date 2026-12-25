import { listen } from "@tauri-apps/api/event";
import { useEffect } from "react";
import { GlassToaster } from "@/components/liquid-glass/glass-toast";
import { AddCustomGameModal } from "./components/AddCustomGameModal";
import { AppUpdateDialog } from "./components/AppUpdateDialog";
import { ConflictModal } from "./components/ConflictModal";
import { GameDetailDrawer } from "./components/GameDetailDrawer";
import { GameGrid } from "./components/GameGrid";
import { SettingsView } from "./components/SettingsView";
import { Sidebar } from "./components/Sidebar";
import { SyncPanel } from "./components/SyncPanel";
import { TitleBar } from "./components/TitleBar";
import { VaultOnboardingModal } from "./components/VaultOnboardingModal";
import { api } from "./lib/api";
import { useAppStore } from "./store/useAppStore";
import type { AppUpdateStatus } from "./types";

export default function App() {
  const bootstrap = useAppStore((s) => s.bootstrap);
  const refreshSnapshots = useAppStore((s) => s.refreshSnapshots);
  const refreshGitHub = useAppStore((s) => s.refreshGitHub);
  const showToast = useAppStore((s) => s.showToast);
  const activeTab = useAppStore((s) => s.activeTab);
  const theme = useAppStore((s) => s.config?.theme ?? "system");
  const updateStatus = useAppStore((s) => s.updateStatus);
  const updateDialogOpen = useAppStore((s) => s.updateDialogOpen);
  const setUpdateStatus = useAppStore((s) => s.setUpdateStatus);
  const setUpdateDialogOpen = useAppStore((s) => s.setUpdateDialogOpen);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) return;
    let unlistenAuto: (() => void) | null = null;
    let unlistenTray: (() => void) | null = null;
    let unlistenUpdate: (() => void) | null = null;

    void api
      .getAppUpdateState()
      .then((st) => setUpdateStatus(st))
      .catch(() => {});
    void api
      .consumePostUpdateNotice()
      .then((notice) => {
        if (notice) showToast("success", notice);
      })
      .catch(() => {});

    void listen<AppUpdateStatus>("app-update-state", (ev) => {
      if (ev.payload) setUpdateStatus(ev.payload);
    }).then((fn) => {
      unlistenUpdate = fn;
    });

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
      unlistenUpdate?.();
    };
  }, [refreshGitHub, refreshSnapshots, setUpdateStatus, showToast]);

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
      <AppUpdateDialog
        open={updateDialogOpen}
        status={updateStatus}
        onOpenChange={setUpdateDialogOpen}
        onStartDownload={async () => {
          try {
            await api.startAppUpdateDownload();
          } catch (e) {
            showToast("error", String(e));
          }
        }}
        onCancelDownload={async () => {
          try {
            const st = await api.cancelAppUpdate();
            setUpdateStatus(st);
          } catch (e) {
            showToast("error", String(e));
          }
        }}
        onApplyUpdate={async () => {
          try {
            await api.applyAppUpdate();
          } catch (e) {
            showToast("error", String(e));
          }
        }}
        onSkipVersion={async (version) => {
          try {
            const st = await api.skipAppUpdateVersion(version);
            setUpdateStatus(st);
            showToast("info", `已跳过 V${version}`);
          } catch (e) {
            showToast("error", String(e));
          }
        }}
        onExportManual={async () => {
          try {
            const dest = await api.exportStagedWindowsUpdate();
            showToast("success", `已导出至 ${dest}`);
          } catch (e) {
            showToast("error", String(e));
          }
        }}
        onRelaunchAdmin={async () => {
          try {
            await api.relaunchAsAdmin();
          } catch (e) {
            showToast("error", String(e));
          }
        }}
        onRetryCheck={async () => {
          try {
            const st = await api.checkAppUpdate();
            setUpdateStatus(st);
            if (st.phase === "up_to_date") {
              showToast("info", `当前已是最新版本 V${st.currentVersion}`);
              setUpdateDialogOpen(false);
            }
          } catch (e) {
            showToast("error", String(e));
          }
        }}
      />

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
