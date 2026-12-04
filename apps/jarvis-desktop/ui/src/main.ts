/** Onboarding page entry: wires status updates, retry, copy buttons, pairing and address. */
import { setupAddressForm } from "./address";
import { busy, byId, show } from "./dom";
import { errorMessage, ipc, type DaemonStatus, type OnboardingInfo } from "./ipc";
import { focusPairing, setupPairing } from "./pair";
import { placeName, render, stageFor, type Stage } from "./view";

const COPIED_LABEL_MS = 1500;

let current: Stage | null = null;

function update(info: OnboardingInfo, status: DaemonStatus | null): void {
  const stage = stageFor(status);
  render(stage, status, info.platform);
  if (stage === "pair" && current !== "pair") focusPairing();
  current = stage;
}

function setupCopyButtons(): void {
  document.querySelectorAll<HTMLButtonElement>("[data-copy]").forEach((button) => {
    const label = button.textContent ?? "Copy";
    button.addEventListener("click", () => {
      void navigator.clipboard.writeText(button.dataset.copy ?? "").then(() => {
        button.textContent = "Copied";
        window.setTimeout(() => (button.textContent = label), COPIED_LABEL_MS);
      });
    });
  });
}

async function start(): Promise<void> {
  const info = await ipc.info();
  document.documentElement.dataset.platform = info.platform;
  setupAddressForm(info);
  setupPairing({ local: info.localDaemon, placeName: placeName(info.platform) });
  setupCopyButtons();
  update(info, info.status);

  await ipc.onStatus((status) => update(info, status));
  const retry = byId<HTMLButtonElement>("retry");
  retry.addEventListener("click", () => void busy(retry, ipc.checkDaemon).then((s) => update(info, s)));
  byId("setup-guide").addEventListener("click", () => void ipc.openSetupGuide());

  if (!info.status) update(info, await ipc.checkDaemon());
}

/** Without the desktop shell (e.g. the dev URL opened in a browser) there is no IPC to wait for. */
function showOutsideApp(): void {
  byId("title").textContent = "This is the desktop app's setup screen";
  byId("lead").textContent = "It only works inside the Jarvis app. To use Jarvis in a browser, open the web app that the service serves.";
  show(byId("connection"), false);
  show(byId("state-browser"), true);
}

function showStartError(err: unknown): void {
  byId("title").textContent = "Jarvis could not start this screen";
  byId("lead").textContent = `${errorMessage(err)} Quit and reopen the app; if it happens again, run \`jarvis doctor\`.`;
  const status = byId("status");
  status.dataset.state = "offline";
  byId("status-text").textContent = "Error";
}

if (!("__TAURI_INTERNALS__" in window)) showOutsideApp();
else void start().catch(showStartError);
