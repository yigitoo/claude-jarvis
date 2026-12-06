import { useHudSession } from "../hooks/useHudSession";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useLocation } from "wouter";
import { Maximize2, Mic, MicOff, Minimize2, X } from "lucide-react";
import { newIdempotencyKey } from "../../../shared/api";
import { useNow } from "../../../shared/hooks/useNow";
import { cx } from "../../../shared/lib/cx";
import { canGoBack } from "../../../shared/lib/history";
import { speakableText, splitSpeechSentences } from "@superskill/protocol";
import { spokenNow } from "../../voice/tts/speaker";
import { captionAt } from "../captions";
import { lastHeard } from "../../voice/conversation/heard";
import { JarvisMark } from "../../../shared/ui/JarvisMark";
import { usePendingApprovals } from "../../approvals/cache";
import { openApprovalsSheet } from "../../approvals/sheetStore";
import { Composer } from "../../composer/components/Composer";
import { useSettings } from "../../settings/store";
import { openPalette } from "../../palette/paletteStore";
import { useAllRecentTasks, useCreateTask } from "../../tasks/hooks/useTasks";
import { stopVoice, voiceMode } from "../../voice/voiceMode";
import { wakeState } from "../../voice/wakeStore";
import { enterFullscreen, exitFullscreen, isFullscreen } from "../fullscreen";
import { HUD_MODE_LABEL, hudMode, micOpen, type HudMode } from "../hudState";
import { HudCore } from "./HudCore";
import { ArtifactsPanel, HudStage } from "./HudStage";
import { closeArtifact, openArtifactId } from "../../artifacts/uiStore";
import { useArtifactList } from "../../artifacts/hooks/useArtifacts";
import { hudStage, stageArtifact, unstageArtifact } from "../stage";
import { hudTalkRequest, requestHudTalk } from "../talk";
import { AgendaPanel, CompactReadout, ReadoutPanel, RecentPanel, TimerPanel } from "./HudPanels";

const HUD_DRAFT_KEY = "jarvis.draft.hud-full";
/** How long a finished answer stays on screen after it was read out. */
const ANSWER_LINGER_MS = 12_000;
const ACTIVE: ReadonlySet<HudMode> = new Set(["listening", "thinking", "speaking"]);

const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

const CORE_VT = { "--vt": "hud-core" } as CSSProperties;

/** The particle sphere; `small` when it has moved aside for the stage. */
function Core({ mode, message, small }: { mode: HudMode; message?: string; small?: boolean }) {
  // Idle, the label says how to start: tap the core (or the wake word, when armed).
  const label = mode === "failed" && message ? message : mode === "standby" ? "Tap to talk" : HUD_MODE_LABEL[mode];
  return (
    <div className={cx("flex flex-col items-center", small ? "py-1" : "h-full min-h-0 justify-center gap-2")}>
      <div className={cx("flex w-full items-center justify-center", !small && "min-h-0 flex-1 [container-type:size]")}>
        <button
          type="button"
          onClick={requestHudTalk}
          aria-label="Talk to Jarvis"
          style={CORE_VT}
          className={cx("jv-vt jv-core-enter relative aspect-square cursor-pointer rounded-full text-fg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-signal", small ? "w-[min(200px,100%)]" : "w-[min(100cqw,100cqh,620px)]")}
        >
          <HudCore mode={mode} className="absolute inset-0 size-full" />
        </button>
      </div>
      {/* Listening, thinking, speaking: the line under the words says it, once. Here only the
          way to start (idle) or what went wrong. */}
      {ACTIVE.has(mode) ? null : (
        <p className={cx("micro-label shrink-0", mode === "failed" ? "text-danger-text" : "text-subtle")}>{label}</p>
      )}
    </div>
  );
}

/**
 * While the HUD is open, artifacts land on its stage instead of the popup: opened ones (a link,
 * the agent's "focus") and ones the agent creates now.
 */
function useStageFeed() {
  const list = useArtifactList(null);
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    const take = () => {
      const id = openArtifactId.get();
      if (!id) return;
      closeArtifact();
      stageArtifact(id);
    };
    take();
    return openArtifactId.subscribe(take);
  }, []);
  useEffect(() => {
    if (!list.data) return;
    const ids = list.data.map((a) => a.id);
    if (seen.current) {
      const fresh = ids.filter((id) => !seen.current!.has(id));
      // Newest last, so the newest ends up first on the stage.
      for (const id of fresh.reverse()) stageArtifact(id);
    }
    seen.current = new Set(ids);
  }, [list.data]);
}

/** The status strip: what Jarvis is doing, the mic, what waits for you, the time, and the way out. */
function StatusStrip({ mode, mic, onExit, full, onToggleFull }: { mode: HudMode; mic: boolean; onExit: () => void; full: boolean; onToggleFull: () => void }) {
  const now = useNow(10_000);
  const approvals = usePendingApprovals();
  const time = new Date(now).toLocaleTimeString(navigator.language, { hour: "2-digit", minute: "2-digit" });
  const item = "micro-label inline-flex items-center gap-1.5";
  return (
    <header data-tauri-drag-region className="flex h-12 items-center gap-3 px-4 sm:gap-5 sm:px-5 mac:pl-(--traffic-lights-w)">
      <span className="inline-flex shrink-0 items-center gap-2.5">
        <JarvisMark live bold className="size-5" />
        <span className="hidden font-mono text-xs font-semibold tracking-[0.3em] sm:inline">JARVIS</span>
      </span>
      {/* The mode itself shows under the core; only a failure is worth repeating up here. */}
      <span role="status" aria-live="polite" className={cx(item, "min-w-0 truncate", mode === "failed" ? "text-danger-text" : "sr-only")}>
        {HUD_MODE_LABEL[mode]}
      </span>
      <span className="ml-auto flex shrink-0 items-center gap-3 sm:gap-4">
        <span
          role="img"
          aria-label={mic ? "Microphone on" : "Microphone off"}
          title={mic ? "Microphone on" : "Microphone off"}
          className={cx("inline-flex size-8 items-center justify-center rounded-md", mic ? "text-signal-text" : "text-subtle")}
        >
          {mic ? <Mic className="size-4" strokeWidth={1.75} aria-hidden="true" /> : <MicOff className="size-4" strokeWidth={1.75} aria-hidden="true" />}
        </span>
        {approvals.length > 0 ? (
          <button type="button" onClick={openApprovalsSheet} className={cx(item, "rounded-sm text-signal-text hover:text-fg focus-visible:outline-2 focus-visible:outline-signal")}>
            <span className="tabular-nums">{approvals.length}</span> waiting
          </button>
        ) : null}
        <span className="font-mono text-xs font-medium tabular-nums lg:hidden">{time}</span>
        <span className="flex items-center gap-1">
          {typeof document.documentElement.requestFullscreen === "function" ? (
            <button
              type="button"
              onClick={onToggleFull}
              aria-label={full ? "Leave full screen (F)" : "Full screen (F)"}
              title={full ? "Leave full screen (F)" : "Full screen (F)"}
              // A phone's HUD already fills the screen: no use for it there.
              className="pressable hidden wide:inline-flex size-11 items-center justify-center rounded-md text-muted hover:bg-fg/8 pointer-fine:size-8 hover:text-fg focus-visible:outline-2 focus-visible:outline-signal"
            >
              {full ? <Minimize2 className="size-4" strokeWidth={1.75} aria-hidden="true" /> : <Maximize2 className="size-4" strokeWidth={1.75} aria-hidden="true" />}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onExit}
            aria-label="Close HUD (Esc)"
            title="Close HUD (Esc)"
            className="pressable inline-flex size-11 items-center justify-center rounded-md text-muted hover:bg-fg/8 pointer-fine:size-8 hover:text-fg focus-visible:outline-2 focus-visible:outline-signal"
          >
            <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </span>
      </span>
    </header>
  );
}

/** A state line over the words: an ember dot and a spaced-caps label. */
function SayLabel({ children, live }: { children: string; live?: boolean }) {
  return (
    <span className={cx("micro-label inline-flex items-center gap-2", live ? "text-signal-text" : "text-subtle")}>
      <span aria-hidden="true" className={cx("size-1.5 rounded-full bg-current", live && "animate-pulse motion-reduce:animate-none")} />
      {children}
    </span>
  );
}

const SAID = "line-clamp-3 max-w-4xl text-2xl leading-snug font-light tracking-tight text-balance text-hud-said sm:line-clamp-2 sm:text-[30px]";

/**
 * The latest exchange, big and light under a soft ember glow: what you just said (in quotes,
 * at once) while Jarvis thinks, then the spoken part of its answer.
 */
function LastExchange({ mode }: { mode: HudMode }) {
  const recent = useAllRecentTasks();
  const last = (recent.data?.items ?? []).find((t) => !t.archivedAt);
  const heard = lastHeard.use();
  const spoken = spokenNow.use();
  const now = useNow(1000);
  // When Jarvis last stopped speaking: the linger counts from there, not from when the answer came.
  const [quietSince, setQuietSince] = useState(0);
  useEffect(() => {
    if (!spoken) setQuietSince(Date.now());
  }, [spoken]);
  const wrap = (label: ReactNode, body: ReactNode) => (
    <div aria-live="polite" className="relative mx-auto flex max-w-4xl flex-col items-center gap-3 text-center">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-[15%] -inset-y-6 -z-10 rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--signal)_14%,transparent),transparent)] blur-xl" />
      {label}
      {body}
    </div>
  );
  if (mode === "listening") return wrap(<SayLabel live>Listening</SayLabel>, <p className={cx(SAID, "text-fg/40")}>…</p>);
  // Just said, task not listed yet: the words at once.
  if (heard && (!last || Date.parse(last.createdAt) < heard.at - 2000)) {
    return wrap(<SayLabel live>Thinking</SayLabel>, <p className={SAID}>“{heard.text}”</p>);
  }
  // An answer that is over (read out, or never spoken) gives way to standby after a while.
  const stale = !spoken && mode !== "speaking" && mode !== "thinking" && last && last.result && now - Math.max(Date.parse(last.updatedAt), heard?.at ?? 0, quietSince) > ANSWER_LINGER_MS;
  if (!last || stale) return wrap(<SayLabel>Standby</SayLabel>, <p className="text-sm text-subtle">Speak, or say “Jarvis”.</p>);
  // The spoken part only: the summary before the first heading (the "## Digest" is for the brain).
  const answer = last.result ? speakableText(last.result).replace(/\n/g, " ") : null;
  // While Jarvis speaks, the caption follows its voice page by page; otherwise the answer's first page.
  const caption = spoken ? captionAt(spoken.sentences, spoken.index) : answer ? captionAt(splitSpeechSentences(answer), 0) : null;
  if (!caption) return wrap(<SayLabel live>Thinking</SayLabel>, <p className={SAID}>“{last.title}”</p>);
  return wrap(<SayLabel live={mode === "speaking"}>{mode === "speaking" ? "Speaking" : "Jarvis"}</SayLabel>, <p key={caption} className={cx(SAID, "jv-rise")}>{caption}</p>);
}

/**
 * The full-screen HUD (route /hud/full): the ember core in the middle, reacting to your voice
 * and Jarvis's; time, timer and this computer's load on the left; what is coming up and the
 * latest conversations on the right; the status strip on top and the composer at the bottom.
 * Esc (or the close button) leaves it; F toggles full screen. Everything shown is real: the
 * clock, GET /v1/system/stats, schedules, tasks, the voice and wake word state.
 */
export function FullHud() {
  useHudSession();
  const voice = voiceMode.use();
  const wake = wakeState.use();
  const mode = hudMode(voice.phase, wake);
  const settings = useSettings();
  const create = useCreateTask();
  const [, navigate] = useLocation();
  const [full, setFull] = useState(isFullscreen);
  // Leaving full screen with the browser's own Esc closes the HUD too (one key out), but not
  // when the F key or the button asked for it.
  const keepOnExit = useRef(false);
  const workspaceId = settings.workspaceId;
  const stage = hudStage.use();
  const staged = stage.length > 0;
  const crowded = stage.length >= 2;
  useStageFeed();

  const leave = () => {
    keepOnExit.current = true;
    exitFullscreen();
    if (canGoBack()) window.history.back();
    else navigate("/");
  };
  const leaveRef = useRef(leave);
  leaveRef.current = leave;

  const toggleFull = () => {
    if (isFullscreen()) {
      keepOnExit.current = true;
      exitFullscreen();
    } else enterFullscreen();
  };
  const toggleRef = useRef(toggleFull);
  toggleRef.current = toggleFull;

  useEffect(() => {
    const onChange = () => {
      const now = isFullscreen();
      setFull(now);
      if (!now && !keepOnExit.current) leaveRef.current();
      keepOnExit.current = false;
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      // Leaving the HUD by a link (a recent chat) ends full screen with it.
      keepOnExit.current = true;
      exitFullscreen();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector("dialog[open]")) return;
      if (e.key === "Escape") {
        e.preventDefault();
        // First Esc stops a voice turn in progress; the next one leaves.
        const phase = voiceMode.get().phase;
        if (phase === "listening" || phase === "replying") return stopVoice();
        // Then each Esc closes the main artifact, and the last one leaves.
        const first = hudStage.get()[0];
        if (first) return unstageArtifact(first);
        leaveRef.current();
      } else if ((e.key === "f" || e.key === "F") && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e.target)) {
        e.preventDefault();
        toggleRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div
      role="region"
      aria-label="Jarvis HUD"
      // Ember whatever the app's accent: the HUD is one look (concept C).
      data-accent="ember"
      className="jv-hud relative isolate flex h-dvh w-full flex-col overflow-hidden bg-hud-bg text-fg [color-scheme:dark]"
    >
      <StatusStrip mode={mode} mic={micOpen(voice.phase, wake)} onExit={leave} full={full} onToggleFull={toggleFull} />
      <CompactReadout className="lg:hidden" />

      <div
        className={cx(
          "grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)] gap-6 px-5 py-4 sm:px-6 sm:py-5",
          crowded ? "lg:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[260px_minmax(0,1fr)]" : "lg:grid-cols-[260px_minmax(0,1fr)_280px] xl:grid-cols-[280px_minmax(0,1fr)_320px]",
        )}
      >
        <aside aria-label="Time and system" className="hidden min-h-0 flex-col gap-8 overflow-y-auto lg:flex">
          {staged ? <Core mode={mode} message={voice.message} small /> : null}
          <ReadoutPanel />
          {crowded ? <ArtifactsPanel /> : null}
          <TimerPanel />
        </aside>

        {staged ? <HudStage ids={stage} /> : <Core mode={mode} message={voice.message} />}

        {crowded ? null : (
          <aside aria-label="Up next and recent" className="hidden min-h-0 flex-col gap-8 overflow-y-auto lg:flex">
            <ArtifactsPanel />
            <AgendaPanel />
            <RecentPanel />
          </aside>
        )}
      </div>

      <footer className="jv-hud-rise flex shrink-0 flex-col gap-6 px-5 pt-5 pb-[calc(env(safe-area-inset-bottom)+20px)] sm:px-6">
        <LastExchange mode={mode} />
        <div className="mx-auto w-full max-w-2xl">
          <Composer
            voiceFirst
            talkRequests={hudTalkRequest}
            withAttachments
            onCommand={openPalette}
            label="Talk to Jarvis"
            placeholder="Speak or type…"
            draftKey={HUD_DRAFT_KEY}
            disabled={!workspaceId}
            disabledReason="Pick a project first"
            onSubmit={async ({ prompt, source }) => {
              if (!workspaceId) return;
              const req = { workspaceId, prompt, mode: settings.mode, source, agent: settings.agent ?? undefined };
              // The HUD stays: the answer shows above the composer and is spoken if voice is on.
              await create.mutateAsync({ req, idempotencyKey: newIdempotencyKey() });
            }}
          />
        </div>
      </footer>
    </div>
  );
}
