import { listen } from "@tauri-apps/api/event";
import { useEffect, useLayoutEffect } from "react";
import { GlassShell } from "./glass/GlassShell";
import { HeroShell } from "./hero/HeroShell";
import { api } from "./lib/api";
import { applyDocumentTheme, setDocumentUiStyle } from "./lib/notify";
import { useAppStore } from "./store/useAppStore";
import type { AppUpdateStatus } from "./types";

export default function App() {
  const bootstrap = useAppStore((s) => s.bootstrap);
  const refreshSnapshots = useAppStore((s) => s.refreshSnapshots);
  const refreshGitHub = useAppStore((s) => s.refreshGitHub);
  const showToast = useAppStore((s) => s.showToast);
  const uiStyle = useAppStore((s) => s.uiStyle);
  const theme = useAppStore((s) => s.config?.theme ?? "system");
  const setUpdateStatus = useAppStore((s) => s.setUpdateStatus);

  useLayoutEffect(() => {
    setDocumentUiStyle(uiStyle);
  }, [uiStyle]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) return;
    let unlistenAuto: (() => void) | null = null;
    let unlistenTray: (() => void) | null = null;
    let unlistenUpdate: (() => void) | null = null;

    void api
      .getAppUpdateState()
      .then((st) => setUpdateStatus(st))
      .catch(() => {});
    void api
      .consumePostUpdateNotice()
      .then((notice) => {
        if (notice) showToast("success", notice);
      })
      .catch(() => {});

    void listen<AppUpdateStatus>("app-update-state", (ev) => {
      if (ev.payload) setUpdateStatus(ev.payload);
    }).then((fn) => {
      unlistenUpdate = fn;
    });

    void listen<{ ok: boolean; message: string }>("auto-backup-event", (ev) => {
      showToast(ev.payload.ok ? "success" : "error", ev.payload.message);
      void refreshSnapshots();
      void refreshGitHub();
    }).then((fn) => {
      unlistenAuto = fn;
    });

    void listen<{ kind: "success" | "error" | "info"; message: string }>(
      "tray-action-event",
      (ev) => {
        showToast(ev.payload.kind, ev.payload.message);
        void refreshSnapshots();
        void refreshGitHub();
      }
    ).then((fn) => {
      unlistenTray = fn;
    });

    return () => {
      unlistenAuto?.();
      unlistenTray?.();
      unlistenUpdate?.();
    };
  }, [refreshGitHub, refreshSnapshots, setUpdateStatus, showToast]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    applyDocumentTheme(theme);
    if (theme === "system") {
      const onChange = () => applyDocumentTheme("system");
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    }
  }, [theme]);

  return uiStyle === "glass" ? <GlassShell /> : <HeroShell />;
}
