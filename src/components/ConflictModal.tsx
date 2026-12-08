import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Cloud, Laptop, Loader2, X } from "lucide-react";
import { formatBytes, formatExactTime } from "../lib/api";
import { useAppStore } from "../store/useAppStore";

export function ConflictModal() {
  const target = useAppStore((s) => s.conflictTarget);
  const setConflictTarget = useAppStore((s) => s.setConflictTarget);
  const resolveConflict = useAppStore((s) => s.resolveConflict);
  const busyAction = useAppStore((s) => s.busyAction);

  const resolving = target ? busyAction === `conflict:${target.game_slug}` : false;

  return (
    <AnimatePresence>
      {target && (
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
            className="glass-elevated w-full max-w-lg rounded-[24px] p-6"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-5 w-5 text-[var(--danger)]" />
                <h3 className="text-[16px] font-semibold">{target.game_name}</h3>
              </div>
              <button
                onClick={() => setConflictTarget(null)}
                className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-[var(--glass-hover)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="glass-card rounded-2xl p-3.5">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--accent)]">
                  <Laptop className="h-3.5 w-3.5" />
                  <span>本机最新</span>
                </div>
                {target.local_latest && (
                  <div className="tabular mt-2 space-y-1 text-[12px] text-[var(--text-secondary)]">
                    <div className="text-[var(--text-primary)] font-medium">
                      {target.local_latest.device_name}
                    </div>
                    <div>{formatExactTime(target.local_latest.created_at)}</div>
                    <div>
                      {target.local_latest.file_count} 文件 · {formatBytes(target.local_latest.zip_bytes)}
                    </div>
                  </div>
                )}
              </div>

              <div className="glass-card rounded-2xl p-3.5">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--success)]">
                  <Cloud className="h-3.5 w-3.5" />
                  <span>GitHub 云端最新</span>
                </div>
                {target.remote_latest && (
                  <div className="tabular mt-2 space-y-1 text-[12px] text-[var(--text-secondary)]">
                    <div className="text-[var(--text-primary)] font-medium">
                      {target.remote_latest.device_name}
                    </div>
                    <div>{formatExactTime(target.remote_latest.created_at)}</div>
                    <div>
                      {target.remote_latest.file_count} 文件 · {formatBytes(target.remote_latest.zip_bytes)}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2">
              <button
                disabled={resolving}
                onClick={() => void resolveConflict(target.game_slug, "pull_overwrite")}
                className="ios-btn-primary flex h-10 items-center justify-center gap-2 rounded-xl text-[13px] font-medium disabled:opacity-50"
              >
                {resolving && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>拉取云端并覆盖本机（自动保护原存档）</span>
              </button>
              <button
                disabled={resolving}
                onClick={() => void resolveConflict(target.game_slug, "push_local")}
                className="ios-btn-glass flex h-10 items-center justify-center rounded-xl text-[13px] font-medium disabled:opacity-50"
              >
                推送本机版本到 GitHub
              </button>
              <button
                disabled={resolving}
                onClick={() => void resolveConflict(target.game_slug, "keep_both")}
                className="ios-btn-glass flex h-10 items-center justify-center rounded-xl text-[13px] font-medium disabled:opacity-50"
              >
                双方均保留至时光机
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
