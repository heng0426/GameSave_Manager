import { open } from "@tauri-apps/plugin-dialog";
import { AnimatePresence, motion } from "framer-motion";
import { FolderOpen, X } from "lucide-react";
import { useState } from "react";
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

  const handleSubmit = async () => {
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
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.94, opacity: 0 }}
            transition={{ type: "spring", stiffness: 400, damping: 32 }}
            className="glass-elevated w-full max-w-md rounded-[24px] p-6"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-semibold">添加自定义游戏</h3>
              <button
                onClick={() => setOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-[var(--glass-hover)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="游戏名称"
                className="ios-input h-10 w-full rounded-xl px-3.5 text-[13px]"
              />

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={savePath}
                  onChange={(e) => setSavePath(e.target.value)}
                  placeholder="存档目录路径"
                  className="ios-input h-10 flex-1 rounded-xl px-3.5 text-[13px]"
                />
                <button
                  onClick={() => void pickFolder()}
                  className="ios-btn-glass flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  title="选择文件夹"
                >
                  <FolderOpen className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={exeName}
                  onChange={(e) => setExeName(e.target.value)}
                  placeholder="进程名（可选，如 game.exe）"
                  className="ios-input h-10 rounded-xl px-3.5 text-[13px]"
                />
                <input
                  type="text"
                  value={steamAppId}
                  onChange={(e) => setSteamAppId(e.target.value)}
                  placeholder="Steam AppID（可选，拉封面）"
                  className="ios-input h-10 rounded-xl px-3.5 text-[13px]"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setOpen(false)}
                className="ios-btn-glass h-9 rounded-xl px-4 text-[13px] font-medium"
              >
                取消
              </button>
              <button
                onClick={() => void handleSubmit()}
                disabled={!name.trim() || !savePath.trim()}
                className="ios-btn-primary h-9 rounded-xl px-5 text-[13px] font-medium disabled:opacity-50"
              >
                保存
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
