import { AlertTriangle, Cloud, Laptop, Loader2 } from "lucide-react";
import { useRef } from "react";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import {
  GlassDialog,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogIcon,
  GlassDialogTitle,
} from "@/components/liquid-glass/glass-dialog";
import { formatBytes, formatExactTime } from "../lib/api";
import { useAppStore } from "../store/useAppStore";
import type { GameSyncSummary } from "../types";

export function ConflictModal() {
  const target = useAppStore((s) => s.conflictTarget);
  const setConflictTarget = useAppStore((s) => s.setConflictTarget);
  const resolveConflict = useAppStore((s) => s.resolveConflict);
  const busyAction = useAppStore((s) => s.busyAction);

  const lastTargetRef = useRef<GameSyncSummary | null>(null);
  if (target) {
    lastTargetRef.current = target;
  }
  const display = target ?? lastTargetRef.current;
  const resolving = display ? busyAction === `conflict:${display.game_slug}` : false;

  return (
    <GlassDialog
      alert
      open={Boolean(target)}
      onOpenChange={(open) => {
        if (!open) setConflictTarget(null);
      }}
    >
      <GlassDialogContent className="w-[min(32rem,calc(100%-2rem))]!">
        <GlassDialogIcon className="text-[var(--danger)]">
          <AlertTriangle />
        </GlassDialogIcon>

        <GlassDialogTitle>{display?.game_name ?? "多机存档冲突"}</GlassDialogTitle>
        <GlassDialogDescription>
          本机与云端均产生了新的快照，请选择冲突处理策略。
        </GlassDialogDescription>

        {display && (
          <div className="grid grid-cols-2 gap-3">
            <div className="glass-card rounded-2xl p-3.5">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--accent)]">
                <Laptop className="h-3.5 w-3.5" />
                <span>本机最新</span>
              </div>
              {display.local_latest && (
                <div className="tabular mt-2 space-y-1 text-[12px] text-[var(--text-secondary)]">
                  <div className="font-medium text-[var(--text-primary)]">
                    {display.local_latest.device_name}
                  </div>
                  <div>{formatExactTime(display.local_latest.created_at)}</div>
                  <div>
                    {display.local_latest.file_count} 文件 ·{" "}
                    {formatBytes(display.local_latest.zip_bytes)}
                  </div>
                </div>
              )}
            </div>

            <div className="glass-card rounded-2xl p-3.5">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--success)]">
                <Cloud className="h-3.5 w-3.5" />
                <span>GitHub 云端最新</span>
              </div>
              {display.remote_latest && (
                <div className="tabular mt-2 space-y-1 text-[12px] text-[var(--text-secondary)]">
                  <div className="font-medium text-[var(--text-primary)]">
                    {display.remote_latest.device_name}
                  </div>
                  <div>{formatExactTime(display.remote_latest.created_at)}</div>
                  <div>
                    {display.remote_latest.file_count} 文件 ·{" "}
                    {formatBytes(display.remote_latest.zip_bytes)}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        <GlassDialogFooter stack>
          <GlassButton
            type="button"
            size="lg"
            material="clear"
            disabled={resolving}
            onClick={() => setConflictTarget(null)}
            className="w-full"
          >
            取消
          </GlassButton>
          <GlassButton
            type="button"
            size="lg"
            material="clear"
            disabled={resolving || !display}
            onClick={() =>
              display && void resolveConflict(display.game_slug, "keep_both")
            }
            className="w-full"
          >
            双方均保留至时光机
          </GlassButton>
          <GlassButton
            type="button"
            size="lg"
            material="clear"
            disabled={resolving || !display}
            onClick={() =>
              display && void resolveConflict(display.game_slug, "push_local")
            }
            className="w-full"
          >
            推送本机版本到 GitHub
          </GlassButton>
          <GlassButton
            type="button"
            size="lg"
            material="tinted"
            disabled={resolving || !display}
            onClick={() =>
              display && void resolveConflict(display.game_slug, "pull_overwrite")
            }
            icon={resolving ? <Loader2 className="animate-spin" /> : undefined}
            iconPosition="start"
            className="w-full bg-[#007AFF] text-white dark:bg-[#0A84FF]"
          >
            {resolving ? "处理中..." : "拉取云端并覆盖本机（自动保护）"}
          </GlassButton>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}
