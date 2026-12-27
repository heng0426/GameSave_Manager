import { GlassToaster } from "@/components/liquid-glass/glass-toast";
import { api } from "../lib/api";
import { useAppStore } from "../store/useAppStore";
import { AddCustomGameModal } from "./AddCustomGameModal";
import { AppUpdateDialog } from "./AppUpdateDialog";
import { ConflictModal } from "./ConflictModal";
import { GameDetailDrawer } from "./GameDetailDrawer";
import { GameGrid } from "./GameGrid";
import { SettingsView } from "./SettingsView";
import { Sidebar } from "./Sidebar";
import { SyncPanel } from "./SyncPanel";
import { TitleBar } from "./TitleBar";
import { VaultOnboardingModal } from "./VaultOnboardingModal";

export function GlassShell() {
  const activeTab = useAppStore((s) => s.activeTab);
  const updateStatus = useAppStore((s) => s.updateStatus);
  const updateDialogOpen = useAppStore((s) => s.updateDialogOpen);
  const setUpdateStatus = useAppStore((s) => s.setUpdateStatus);
  const setUpdateDialogOpen = useAppStore((s) => s.setUpdateDialogOpen);
  const showToast = useAppStore((s) => s.showToast);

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
