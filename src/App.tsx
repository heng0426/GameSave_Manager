import { listen } from "@tauri-apps/api/event";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import { useEffect } from "react";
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
  const toast = useAppStore((s) => s.toast);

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
    if (theme === "system") {
      root.removeAttribute("data-theme");
    } else {
      root.setAttribute("data-theme", theme);
    }
  }, [theme]);

  return (
    <div className="glass-surface relative flex h-screen w-screen flex-col overflow-hidden rounded-xl border border-[var(--glass-border)]">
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

      {/* Floating iOS Toast Capsule */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ y: 24, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 16, opacity: 0, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className="glass-elevated fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full px-4 py-2 text-[13px] font-medium"
          >
            {toast.kind === "success" && (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--success)]" />
            )}
            {toast.kind === "error" && (
              <AlertCircle className="h-4 w-4 shrink-0 text-[var(--danger)]" />
            )}
            {toast.kind === "info" && (
              <Info className="h-4 w-4 shrink-0 text-[var(--accent)]" />
            )}
            <span>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
