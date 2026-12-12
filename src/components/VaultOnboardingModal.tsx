import { open } from "@tauri-apps/plugin-dialog";
import { FolderOpen, HardDrive, Loader2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import {
  GlassDialog,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogIcon,
  GlassDialogTitle,
} from "@/components/liquid-glass/glass-dialog";
import { GlassInput } from "@/components/liquid-glass/glass-input";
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

  const isOpen = Boolean(config && !config.vault_initialized);

  const pickDir = async () => {
    const selected = await open({
      directory: true,
      multiple: false,
      title: "选择备份库目录（建议非 C 盘）",
    });
    if (typeof selected === "string") {
      setPathInput(selected);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!pathInput.trim() || busyAction === "vault") return;
    void setVaultPath(pathInput.trim(), false);
  };

  return (
    <GlassDialog alert open={isOpen} onOpenChange={() => {}}>
      <GlassDialogContent
        className="w-[min(28rem,calc(100%-2rem))]!"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
        <GlassDialogIcon className="bg-[#007AFF]/15 text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF]">
          <HardDrive />
        </GlassDialogIcon>

        <GlassDialogTitle>选择本地备份库位置</GlassDialogTitle>
        <GlassDialogDescription>
          所有存档快照、高清封面与规则库均存于此处，默认避开 C 盘。
        </GlassDialogDescription>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <GlassInput
              size="md"
              value={pathInput}
              onValueChange={setPathInput}
              placeholder="备份库目录路径"
              clearLabel="清空路径"
              aria-label="备份库目录路径"
              required
              className="min-w-0 flex-1"
            />
            <GlassButton
              size="md"
              material="clear"
              onClick={() => void pickDir()}
              icon={<FolderOpen />}
              title="浏览文件夹"
              aria-label="浏览文件夹"
            />
          </div>

          <GlassDialogFooter>
            <GlassButton
              type="submit"
              size="lg"
              material="tinted"
              disabled={!pathInput.trim() || busyAction === "vault"}
              icon={busyAction === "vault" ? <Loader2 className="animate-spin" /> : undefined}
              iconPosition="start"
              className="w-full bg-[#007AFF] text-white dark:bg-[#0A84FF]"
            >
              {busyAction === "vault" ? "初始化中..." : "确认并开始扫描"}
            </GlassButton>
          </GlassDialogFooter>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  );
}
