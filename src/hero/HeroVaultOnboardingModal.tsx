import { open } from "@tauri-apps/plugin-dialog";
import { FolderOpen, HardDrive } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { AlertDialog, Button, Input, Label, TextField } from "@heroui/react";
import { useAppStore } from "../store/useAppStore";

export function HeroVaultOnboardingModal() {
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
  const busy = busyAction === "vault";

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

  const handleSubmit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!pathInput.trim() || busy) return;
    void setVaultPath(pathInput.trim(), false);
  };

  return (
    <AlertDialog.Backdrop
      isOpen={isOpen}
      onOpenChange={() => {}}
      isDismissable={false}
      isKeyboardDismissDisabled
      variant="blur"
    >
      <AlertDialog.Container placement="center">
        <AlertDialog.Dialog className="w-[min(30rem,calc(100vw-2rem))] max-w-none">
          <AlertDialog.Header className="mb-3 gap-2.5">
            <AlertDialog.Icon className="bg-accent-soft text-accent">
              <HardDrive className="size-5" />
            </AlertDialog.Icon>
            <div>
              <AlertDialog.Heading>初始化本地备份库（Vault）</AlertDialog.Heading>
              <p className="mt-1 text-xs text-muted">
                存档快照、封面缓存与规则库将集中存放在此处，默认避开系统盘。
              </p>
            </div>
          </AlertDialog.Header>

          <form onSubmit={handleSubmit}>
            <AlertDialog.Body>
              <div className="flex items-end gap-2">
                <TextField
                  fullWidth
                  variant="secondary"
                  value={pathInput}
                  onChange={setPathInput}
                >
                  <Label className="text-xs text-muted">Vault 根目录</Label>
                  <Input
                    variant="secondary"
                    placeholder="D:\GameSaveVault"
                    className="h-9 font-mono text-[12.5px]"
                  />
                </TextField>
                <Button
                  size="sm"
                  variant="secondary"
                  onPress={() => void pickDir()}
                  className="h-9 shrink-0 [&_svg]:size-3.5"
                >
                  <FolderOpen />
                  浏览
                </Button>
              </div>
            </AlertDialog.Body>

            <AlertDialog.Footer>
              <Button
                type="submit"
                fullWidth
                variant="primary"
                isPending={busy}
                isDisabled={!pathInput.trim()}
              >
                {busy ? "初始化中..." : "确认目录并开始扫描"}
              </Button>
            </AlertDialog.Footer>
          </form>
        </AlertDialog.Dialog>
      </AlertDialog.Container>
    </AlertDialog.Backdrop>
  );
}
