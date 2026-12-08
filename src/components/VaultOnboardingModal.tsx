import { open } from "@tauri-apps/plugin-dialog";
import { FolderOpen, HardDrive, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useAppStore } from "../store/useAppStore";

export function VaultOnboardingModal() {
  const config = useAppStore((s) => s.config);
  const setVaultPath = useAppStore((s) => s.setVaultPath);
  const busyAction = useAppStore((s) => s.busyAction);

  const [pathInput, setPathInput] = useState("");

  useEffect(() => {
    if (config && !pathInput) {
      setPathInput(config.vault_path);
    }
  }, [config, pathInput]);

  if (!config || config.vault_initialized) return null;

  const pickDir = async () => {
    const selected = await open({ directory: true, multiple: false, title: "选择备份库目录（建议非 C 盘）" });
    if (typeof selected === "string") {
      setPathInput(selected);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-md">
      <div className="glass-elevated w-full max-w-md rounded-[26px] p-6">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent)] text-white shadow-md">
          <HardDrive className="h-6 w-6" />
        </div>

        <h2 className="mt-4 text-[18px] font-semibold">选择本地备份库位置</h2>
        <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
          所有存档快照、高清封面与规则库均存于此处，默认避开 C 盘。
        </p>

        <div className="mt-4 flex items-center gap-2">
          <input
            type="text"
            value={pathInput}
            onChange={(e) => setPathInput(e.target.value)}
            className="ios-input h-10 flex-1 rounded-xl px-3.5 text-[13px]"
          />
          <button
            onClick={() => void pickDir()}
            className="ios-btn-glass flex h-10 w-10 items-center justify-center rounded-xl"
            title="浏览文件夹"
          >
            <FolderOpen className="h-4 w-4" />
          </button>
        </div>

        <button
          onClick={() => void setVaultPath(pathInput, false)}
          disabled={!pathInput.trim() || busyAction === "vault"}
          className="ios-btn-primary mt-5 flex h-10 w-full items-center justify-center gap-2 rounded-xl text-[14px] font-medium disabled:opacity-50"
        >
          {busyAction === "vault" && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>确认并开始扫描</span>
        </button>
      </div>
    </div>
  );
}
