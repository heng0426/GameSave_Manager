import { open } from "@tauri-apps/plugin-dialog";
import { FolderOpen } from "lucide-react";
import { useState, type FormEvent } from "react";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import {
  GlassDialog,
  GlassDialogContent,
  GlassDialogFooter,
  GlassDialogTitle,
} from "@/components/liquid-glass/glass-dialog";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { useAppStore } from "../store/useAppStore";

export function AddCustomGameModal() {
  const isOpen = useAppStore((s) => s.showAddCustomModal);
  const setOpen = useAppStore((s) => s.setShowAddCustomModal);
  const addCustomGame = useAppStore((s) => s.addCustomGame);

  const [name, setName] = useState("");
  const [savePath, setSavePath] = useState("");
  const [exeName, setExeName] = useState("");
  const [steamAppId, setSteamAppId] = useState("");

  const pickFolder = async () => {
    const selected = await open({ directory: true, multiple: false, title: "选择游戏存档目录" });
    if (typeof selected === "string") {
      setSavePath(selected);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !savePath.trim()) return;
    const appIdNum = steamAppId.trim() ? Number(steamAppId.trim()) : null;
    await addCustomGame({
      name: name.trim(),
      save_paths: [savePath.trim()],
      executable_name: exeName.trim() || null,
      steam_app_id: appIdNum && Number.isFinite(appIdNum) ? appIdNum : null,
    });
    setName("");
    setSavePath("");
    setExeName("");
    setSteamAppId("");
  };

  return (
    <GlassDialog open={isOpen} onOpenChange={setOpen}>
      <GlassDialogContent className="w-[min(30rem,calc(100%-2rem))]!">
        <GlassDialogTitle>添加自定义游戏</GlassDialogTitle>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-3">
          <div className="flex flex-col gap-3">
            <GlassInput
              size="md"
              value={name}
              onValueChange={setName}
              placeholder="游戏名称"
              clearLabel="清空游戏名称"
              aria-label="游戏名称"
              required
              className="w-full"
            />

            <div className="flex items-center gap-2">
              <GlassInput
                size="md"
                value={savePath}
                onValueChange={setSavePath}
                placeholder="存档目录路径"
                clearLabel="清空路径"
                aria-label="存档目录路径"
                required
                className="min-w-0 flex-1"
              />
              <GlassButton
                size="md"
                material="clear"
                onClick={() => void pickFolder()}
                icon={<FolderOpen />}
                title="选择文件夹"
                aria-label="选择文件夹"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <GlassInput
                size="md"
                value={exeName}
                onValueChange={setExeName}
                placeholder="进程名（可选）"
                clearLabel="清空进程名"
                aria-label="进程名"
                className="w-full"
              />
              <GlassInput
                size="md"
                value={steamAppId}
                onValueChange={setSteamAppId}
                placeholder="Steam AppID（可选）"
                clearLabel="清空 AppID"
                aria-label="Steam AppID"
                className="w-full"
              />
            </div>
          </div>

          <GlassDialogFooter>
            <GlassButton
              type="button"
              size="lg"
              material="clear"
              onClick={() => setOpen(false)}
            >
              取消
            </GlassButton>
            <GlassButton
              type="submit"
              size="lg"
              material="tinted"
              disabled={!name.trim() || !savePath.trim()}
              className="bg-[#007AFF] text-white dark:bg-[#0A84FF]"
            >
              保存
            </GlassButton>
          </GlassDialogFooter>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  );
}
