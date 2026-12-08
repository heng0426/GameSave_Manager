import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";

// Disable default WebView2 browser context menu everywhere except editable text controls
// or elements explicitly opting in via data-allow-contextmenu="true".
document.addEventListener("contextmenu", (event) => {
  const target = event.target as HTMLElement | null;
  if (!target) {
    event.preventDefault();
    return;
  }
  const allow = target.closest(
    'input, textarea, [contenteditable="true"], [data-allow-contextmenu="true"]'
  );
  if (!allow) {
    event.preventDefault();
  }
});

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
