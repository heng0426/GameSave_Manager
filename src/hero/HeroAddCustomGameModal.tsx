import { open } from "@tauri-apps/plugin-dialog";
import { FolderOpen, Gamepad2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button, Input, Label, Modal, TextField } from "@heroui/react";
import { useAppStore } from "../store/useAppStore";

export function HeroAddCustomGameModal() {
  const isOpen = useAppStore((s) => s.showAddCustomModal);
  const setOpen = useAppStore((s) => s.setShowAddCustomModal);
  const addCustomGame = useAppStore((s) => s.addCustomGame);

  const [name, setName] = useState("");
  const [savePath, setSavePath] = useState("");
  const [exeName, setExeName] = useState("");
  const [steamAppId, setSteamAppId] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const pickFolder = async () => {
    const selected = await open({
      directory: true,
      multiple: false,
      title: "选择游戏存档目录",
    });
    if (typeof selected === "string") {
      setSavePath(selected);
    }
  };

  const resetAndClose = () => {
    setName("");
    setSavePath("");
    setExeName("");
    setSteamAppId("");
    setOpen(false);
  };

  const handleSubmit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!name.trim() || !savePath.trim() || submitting) return;
    setSubmitting(true);
    try {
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
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal.Backdrop isOpen={isOpen} onOpenChange={setOpen} variant="blur">
      <Modal.Container placement="center">
        <Modal.Dialog className="w-[min(31rem,calc(100vw-2rem))] max-w-none">
          <Modal.CloseTrigger />
          <Modal.Header className="mb-3 gap-2.5">
            <Modal.Icon className="bg-accent-soft text-accent">
              <Gamepad2 className="size-5" />
            </Modal.Icon>
            <Modal.Heading>添加自定义游戏</Modal.Heading>
          </Modal.Header>

          <form onSubmit={(e) => void handleSubmit(e)}>
            <Modal.Body className="space-y-3.5">
              <TextField fullWidth variant="secondary" value={name} onChange={setName}>
                <Label className="text-xs text-muted">游戏名称</Label>
                <Input
                  variant="secondary"
                  placeholder="例如：黑神话：悟空"
                  className="h-9 text-[13px]"
                />
              </TextField>

              <div className="flex items-end gap-2">
                <TextField
                  fullWidth
                  variant="secondary"
                  value={savePath}
                  onChange={setSavePath}
                >
                  <Label className="text-xs text-muted">存档目录路径</Label>
                  <Input
                    variant="secondary"
                    placeholder="C:\Users\...\Saved\SaveGames"
                    className="h-9 font-mono text-[12.5px]"
                  />
                </TextField>
                <Button
                  size="sm"
                  variant="secondary"
                  onPress={() => void pickFolder()}
                  className="h-9 shrink-0 [&_svg]:size-3.5"
                >
                  <FolderOpen />
                  浏览
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <TextField fullWidth variant="secondary" value={exeName} onChange={setExeName}>
                  <Label className="text-xs text-muted">进程名（可选，用于退出自动备份）</Label>
                  <Input
                    variant="secondary"
                    placeholder="game.exe"
                    className="h-9 font-mono text-[12.5px]"
                  />
                </TextField>

                <TextField
                  fullWidth
                  variant="secondary"
                  value={steamAppId}
                  onChange={setSteamAppId}
                >
                  <Label className="text-xs text-muted">Steam AppID（可选，用于封面）</Label>
                  <Input
                    variant="secondary"
                    placeholder="2358720"
                    className="h-9 font-mono text-[12.5px] tabular-nums"
                  />
                </TextField>
              </div>
            </Modal.Body>

            <Modal.Footer>
              <Button variant="secondary" isDisabled={submitting} onPress={resetAndClose}>
                取消
              </Button>
              <Button
                type="submit"
                variant="primary"
                isPending={submitting}
                isDisabled={!name.trim() || !savePath.trim()}
              >
                {submitting ? "保存中..." : "添加并扫描"}
              </Button>
            </Modal.Footer>
          </form>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
