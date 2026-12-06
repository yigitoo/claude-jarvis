import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { App } from "./app/App";
import { reloadOnce } from "./app/ScreenErrorBoundary";
import { applyAccent, applyTheme, getSettings, applyChatText } from "./features/settings/store";
import { consumePairHash } from "./features/auth/pairHash";
import { markShell } from "./shared/lib/desktopShell";
import { pathToHashRoute } from "./shared/lib/pathRoute";
import { registerServiceWorker } from "./shared/lib/serviceWorker";
import { installBackGesture } from "./shared/lib/backGesture";

// A code chunk from an older build is gone (Jarvis was updated while this page was open).
window.addEventListener("vite:preloadError", (e) => {
  if (reloadOnce()) e.preventDefault();
});

pathToHashRoute();
markShell();
applyTheme(getSettings().theme);
applyAccent(getSettings().accent);
applyChatText(getSettings());
consumePairHash();

const root = document.getElementById("root");
if (!root) throw new Error("#root missing from index.html");
installBackGesture();
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

registerServiceWorker();
