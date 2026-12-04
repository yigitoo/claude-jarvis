import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { App } from "./app/App";
import { applyTheme, getSettings } from "./features/settings/store";
import { consumePairHash } from "./features/auth/pairHash";
import { markShell } from "./shared/lib/desktopShell";
import { pathToHashRoute } from "./shared/lib/pathRoute";
import { registerServiceWorker } from "./shared/lib/serviceWorker";

pathToHashRoute();
markShell();
applyTheme(getSettings().theme);
consumePairHash();

const root = document.getElementById("root");
if (!root) throw new Error("#root missing from index.html");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

registerServiceWorker();
