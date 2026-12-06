import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { TtsStatus } from "@superskill/protocol";
import { api } from "../../../shared/api";
import { DEFAULT_SETTINGS, getSettings, updateSettings } from "../store";
import { browserVoiceOptions, kokoroSummary, SpeakRepliesRows } from "./SpeakRepliesRows";

vi.mock("../../../shared/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../shared/api")>();
  return { ...actual, api: { ...actual.api, ttsStatus: vi.fn() } };
});

const ready: TtsStatus = { provider: "kokoro-mlx", ready: true, engine: "kokoro-mlx", state: "ready", voice: "bm_george", speed: 1, languages: ["en", "en-GB"], voices: ["bm_george", "bm_fable", "af_heart", "ff_siwis"] };
const browserOnly: TtsStatus = {
  ...ready, provider: "browser", ready: false, engine: null, state: "disabled", languages: [], voices: [],
  detail: 'speech.tts.provider is "browser"', hint: 'Set speech.tts.provider to "kokoro-mlx" in config.json.',
};

function renderRows() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <SpeakRepliesRows />
    </QueryClientProvider>,
  );
}

describe("Settings > Voice: speak replies", () => {
  beforeEach(() => {
    vi.mocked(api.ttsStatus).mockReset();
    updateSettings({ ...DEFAULT_SETTINGS });
  });

  it("offers Off / Browser voice / Kokoro, with Kokoro disabled and its reason when not ready", async () => {
    vi.mocked(api.ttsStatus).mockResolvedValue(browserOnly);
    updateSettings({ speakReplies: "browser" });
    renderRows();
    const group = screen.getByRole("radiogroup", { name: "Speak replies" });
    expect(within(group).getByRole("radio", { name: /Browser voice/ })).toBeChecked();
    const kokoro = within(group).getByRole("radio", { name: /Kokoro on this Mac/ });
    expect(await within(group).findByText(/Off on your computer\. Set speech\.tts\.provider/)).toBeInTheDocument();
    expect(kokoro).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Voice" })).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "Speaking speed" })).toBeInTheDocument();
  });

  it("lets Kokoro be chosen when ready, then shows its voices and keeps a browser voice for Türkçe", async () => {
    vi.mocked(api.ttsStatus).mockResolvedValue(ready);
    renderRows();
    const kokoro = screen.getByRole("radio", { name: /Kokoro on this Mac/ });
    await screen.findByText(/Ready\. Natural voice/);
    expect(kokoro).toBeEnabled();
    await userEvent.click(kokoro);
    expect(getSettings().speakReplies).toBe("kokoro");
    const voice = screen.getByRole("combobox", { name: "Kokoro voice" });
    const labels = within(voice).getAllByRole("option").map((o) => o.textContent);
    expect(labels).toEqual(["Default · George · British male", "George · British male", "Fable · British male", "Heart · American female"]);
    await userEvent.selectOptions(voice, "bm_fable");
    expect(getSettings().kokoroVoice).toBe("bm_fable");
    expect(screen.getByRole("combobox", { name: "Browser voice" })).toBeInTheDocument();
    expect(screen.getByText(/For languages Kokoro doesn't speak/)).toBeInTheDocument();
  });

  it("persists the speed and hides the voice rows when off", async () => {
    vi.mocked(api.ttsStatus).mockResolvedValue(browserOnly);
    renderRows();
    await userEvent.click(screen.getByRole("radio", { name: "1.15×" }));
    expect(getSettings().speechRate).toBe(1.15);
    expect(JSON.parse(localStorage.getItem("jarvis.settings") ?? "{}")).toMatchObject({ speechRate: 1.15 });
    await userEvent.click(screen.getByRole("radio", { name: /^Off/ }));
    expect(getSettings().speakReplies).toBe("off");
    expect(screen.queryByRole("combobox", { name: "Voice" })).toBeNull();
    expect(screen.queryByRole("radiogroup", { name: "Speaking speed" })).toBeNull();
  });

  it("explains an unreachable computer and a Kokoro that isn't ready", () => {
    expect(kokoroSummary(undefined, false, "en-US")).toEqual({ hint: "Couldn't reach speech out on your computer.", ready: false });
    expect(kokoroSummary({ ...ready, ready: false, engine: null, state: "unavailable", detail: "mlx-audio not found", hint: "uv tool install mlx-audio" }, false, "en-US").hint).toBe(
      "Not ready: mlx-audio not found. uv tool install mlx-audio",
    );
    expect(kokoroSummary(ready, false, "tr-TR").hint).toMatch(/This language uses the browser voice/);
  });

  it("offers only the good Turkish voice, after an automatic choice", () => {
    const v = (name: string, lang: string, localService = true) => ({ voiceURI: name, name, lang, localService, default: false });
    const options = browserVoiceOptions([v("Google Türkçe", "tr-TR", false), v("Yelda (Enhanced)", "tr-TR"), v("Samantha", "en-US")], "tr-TR");
    expect(options.map((o) => o.label)).toEqual(["Automatic · Yelda (Enhanced)", "Yelda (Enhanced)"]);
  });
});
