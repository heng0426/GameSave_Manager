import { toast as heroToast } from "@heroui/react";
import { toast as glassToast } from "@/components/liquid-glass/glass-toast";
import type { UiStyle } from "../types";

const UI_STYLE_KEY = "gamesave_ui_style";
const THEME_KEY = "gamesave_theme";

let currentUiStyle: UiStyle = readStoredUiStyle();

export function readStoredUiStyle(): UiStyle {
  try {
    return localStorage.getItem(UI_STYLE_KEY) === "glass" ? "glass" : "heroui";
  } catch {
    return "heroui";
  }
}

export function setDocumentUiStyle(style: UiStyle) {
  currentUiStyle = style;
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-ui-style", style);
  }
  try {
    localStorage.setItem(UI_STYLE_KEY, style);
  } catch {
    // ignore storage errors
  }
}

export function applyDocumentTheme(mode: "system" | "light" | "dark") {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const isDark =
    mode === "dark" ||
    (mode === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  root.classList.toggle("dark", isDark);
  root.classList.toggle("light", !isDark);
  root.setAttribute("data-theme", isDark ? "dark" : "light");
  root.style.colorScheme = isDark ? "dark" : "light";
  try {
    localStorage.setItem(THEME_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

export function getCurrentUiStyle(): UiStyle {
  return currentUiStyle;
}

export const notify = {
  success(message: string) {
    if (currentUiStyle === "glass") {
      glassToast.success(message);
    } else {
      heroToast.success(message, { timeout: 2600 });
    }
  },
  error(message: string) {
    if (currentUiStyle === "glass") {
      glassToast.error(message);
    } else {
      heroToast.danger(message, { timeout: 3800 });
    }
  },
  info(message: string) {
    if (currentUiStyle === "glass") {
      glassToast.info(message);
    } else {
      heroToast.info(message, { timeout: 2800 });
    }
  },
  warning(message: string) {
    if (currentUiStyle === "glass") {
      glassToast.info(message);
    } else {
      heroToast.warning(message, { timeout: 3200 });
    }
  },
};
