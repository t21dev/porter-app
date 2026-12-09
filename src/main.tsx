import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { revealWindow } from "./lib/window";
import { useLanguageStore } from "./store/languageStore";
import { syncCloseToTray } from "./store/trayStore";
import "./index.css";

/** Re-renders the whole app when the language changes, so every `t()` updates. */
function LanguageRoot() {
  useLanguageStore((s) => s.language);
  return <App />;
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <LanguageRoot />
  </React.StrictMode>,
);

revealWindow();
syncCloseToTray();
