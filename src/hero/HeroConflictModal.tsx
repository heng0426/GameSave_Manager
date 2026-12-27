import { AlertTriangle, Cloud, Laptop } from "lucide-react";
import { useRef } from "react";
import { AlertDialog, Button, Chip, Surface } from "@heroui/react";
import { formatBytes, formatExactTime } from "../lib/api";
import { useAppStore } from "../store/useAppStore";
import type { GameSyncSummary } from "../types";

export function HeroConflictModal() {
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
    <AlertDialog.Backdrop
      isOpen={Boolean(target)}
      onOpenChange={(open) => {
        if (!open && !resolving) setConflictTarget(null);
      }}
      isDismissable={!resolving}
      variant="blur"
    >
      <AlertDialog.Container placement="center">
        <AlertDialog.Dialog className="w-[min(34rem,calc(100vw-2rem))] max-w-none">
          <AlertDialog.Header className="gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <AlertDialog.Icon className="bg-danger-soft text-danger-soft-foreground">
                <AlertTriangle className="size-5" />
              </AlertDialog.Icon>
              <Chip size="sm" variant="soft" color="danger">
                多机分叉冲突
              </Chip>
            </div>
            <div>
              <AlertDialog.Heading>{display?.game_name ?? "多机存档冲突"}</AlertDialog.Heading>
              <p className="mt-1 text-xs text-muted">
                本机与云端各自产生了新的快照，请选择合并或覆盖策略。
              </p>
            </div>
          </AlertDialog.Header>

          <AlertDialog.Body className="space-y-3">
            {display && (
              <div className="grid grid-cols-2 gap-3">
                <Surface variant="secondary" className="space-y-2 rounded-xl p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-accent">
                    <Laptop className="size-3.5" />
                    <span>本机最新</span>
                  </div>
                  {display.local_latest ? (
                    <div className="space-y-1 font-mono text-xs text-muted tabular-nums">
                      <div className="truncate font-sans text-[13px] font-medium text-foreground">
                        {display.local_latest.device_name}
                      </div>
                      <div>{formatExactTime(display.local_latest.created_at)}</div>
                      <div>
                        {display.local_latest.file_count} 文件 ·{" "}
                        {formatBytes(display.local_latest.zip_bytes)}
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-muted">无本地快照</div>
                  )}
                </Surface>

                <Surface variant="secondary" className="space-y-2 rounded-xl p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-success">
                    <Cloud className="size-3.5" />
                    <span>GitHub 云端最新</span>
                  </div>
                  {display.remote_latest ? (
                    <div className="space-y-1 font-mono text-xs text-muted tabular-nums">
                      <div className="truncate font-sans text-[13px] font-medium text-foreground">
                        {display.remote_latest.device_name}
                      </div>
                      <div>{formatExactTime(display.remote_latest.created_at)}</div>
                      <div>
                        {display.remote_latest.file_count} 文件 ·{" "}
                        {formatBytes(display.remote_latest.zip_bytes)}
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-muted">无云端快照</div>
                  )}
                </Surface>
              </div>
            )}
          </AlertDialog.Body>

          <AlertDialog.Footer className="flex-col gap-2">
            <Button
              fullWidth
              variant="primary"
              isPending={resolving}
              isDisabled={!display}
              onPress={() =>
                display && void resolveConflict(display.game_slug, "pull_overwrite")
              }
            >
              {resolving ? "处理中..." : "拉取云端并覆盖本机（自动保护原存档）"}
            </Button>

            <div className="grid w-full grid-cols-2 gap-2">
              <Button
                fullWidth
                variant="secondary"
                isDisabled={resolving || !display}
                onPress={() =>
                  display && void resolveConflict(display.game_slug, "push_local")
                }
              >
                推送本机版本到云端
              </Button>
              <Button
                fullWidth
                variant="secondary"
                isDisabled={resolving || !display}
                onPress={() =>
                  display && void resolveConflict(display.game_slug, "keep_both")
                }
              >
                双方均保留至时光机
              </Button>
            </div>

            <Button
              fullWidth
              variant="tertiary"
              isDisabled={resolving}
              onPress={() => setConflictTarget(null)}
            >
              稍后处理
            </Button>
          </AlertDialog.Footer>
        </AlertDialog.Dialog>
      </AlertDialog.Container>
    </AlertDialog.Backdrop>
  );
}
