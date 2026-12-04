/** "Change" daemon address: inline form in the status group. Saving restarts the app. */
import { busy, byId, setError, show } from "./dom";
import { errorMessage, ipc, type OnboardingInfo } from "./ipc";

export function setupAddressForm(info: OnboardingInfo): void {
  const form = byId<HTMLFormElement>("address-form");
  const input = byId<HTMLInputElement>("address-input");
  const change = byId<HTMLButtonElement>("change-address");
  const error = byId("address-error");

  byId("address").textContent = info.daemonUrl;
  if (info.daemonUrlLocked) {
    change.hidden = true;
    return;
  }

  const open = (visible: boolean) => {
    show(form, visible);
    change.hidden = visible;
    setError(error, null);
    if (visible) {
      input.value = info.daemonUrl;
      input.select();
    }
  };

  change.addEventListener("click", () => open(true));
  byId("address-cancel").addEventListener("click", () => open(false));
  form.addEventListener("keydown", (e) => {
    if (e.key === "Escape") open(false);
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const submit = form.querySelector<HTMLButtonElement>("button[type=submit]");
    if (!submit) return;
    void busy(submit, () => ipc.setDaemonUrl(input.value)).catch((err: unknown) => setError(error, errorMessage(err)));
  });
}
