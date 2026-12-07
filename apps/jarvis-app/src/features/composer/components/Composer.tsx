import { Loader } from "../../../shared/ui/Loader";
import { Keyboard, Square } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cx } from "../../../shared/lib/cx";
import { hasNativeVoicePill } from "../../../shared/lib/desktopShell";
import { speechLang, useSettings } from "../../settings/store";
import { useVoiceCommandRouter } from "../../actions/hooks/useVoiceCommandRouter";
import { attachmentsStore, clearAttachments, libraryIdsOf, withFiles } from "../../vision/attachmentsStore";
import { useVoiceHost } from "../../voice/voiceHost";
import { stopVoice, voiceMode } from "../../voice/voiceMode";
import { VoiceStage } from "../../voice/pill/VoiceStage";
import { lastHeard } from "../../voice/conversation/heard";
import { wakeState } from "../../voice/wakeStore";
import { useComposer, type ComposerSubmit } from "../hooks/useComposer";
import { useInlineDictation } from "../hooks/useInlineDictation";
import { usePushToTalk } from "../hooks/usePushToTalk";
import { sendOnEnter, useAutoGrow, useComposerAutoFocus } from "../hooks/useTextareaBehavior";
import { AttachMenu } from "./AttachMenu";
import { modeMenuItems } from "../modeMenu";
import type { MenuItem } from "../../../shared/ui/Menu";
import { attachFiles } from "../../vision/attachFiles";
import { AttachmentTray } from "./AttachmentTray";
import { ComposerStatus } from "./ComposerStatus";
import { ComposerTextarea } from "./ComposerTextarea";
import { MicButton } from "./MicButton";
import { VoiceSendButton } from "./VoiceSendButton";
import type { AgentId } from "@superskill/protocol";
import { useLocation } from "wouter";
import { openApprovalsSheet } from "../../approvals/sheetStore";
import { updateSettings } from "../../settings/store";
import { filterSlash, slashQuery, type SlashContext, type SlashItem } from "../slash/slashItems";
import { SlashMenu, slashOptionId } from "../slash/SlashMenu";
import { useSlashItems } from "../slash/useSlashItems";
import { insertMention, mentionQuery } from "../mention/mentions";
import { MentionMenu, mentionOptionId, useMentionMatches } from "../mention/MentionMenu";
import { composerFill } from "../fillStore";

const MAX_HEIGHT = 200;

export interface ComposerProps {
  label: string;
  placeholder: string;
  onSubmit: ComposerSubmit;
  disabled?: boolean;
  disabledReason?: string;
  draftKey?: string;
  autoFocus?: boolean;
  /** Include pending camera snapshots with the message (and offer the camera in "+"). */
  withAttachments?: boolean;
  /** Open the command palette: from "+", or "/" typed into an empty field. */
  onCommand?: () => void;
  /** Shown above the field (the context line); hidden while the pill is on stage. */
  header?: ReactNode;
  /** Whose skills "/" lists: the agent and folder this message goes to (default: the settings'). */
  slash?: { agent?: AgentId | null; workspaceId?: string };
  /** While the task runs: a stop button in the field, next to the mic (as in Claude); it turns into send (queue) once you type. */
  stop?: { onStop: () => void; pending: boolean };
  /**
   * Hands-free (the HUD): no talk button. It listens as it opens and again after each reply;
   * a turn with nothing said leaves it idle until `talkRequests` bumps (a tap on the core) or the
   * wake word. The text field only after the keyboard button.
   */
  voiceFirst?: boolean;
  talkRequests?: { get: () => number; subscribe: (l: () => void) => () => void };
  /** More items for the "+" menu, after a rule; the four modes when not given. */
  menuExtra?: MenuItem[];
}

/**
 * One rounded field: "+" | text | mic (dictation) | talk-or-send. "Talk to Jarvis" starts full
 * voice mode: the composer condenses into the dot-matrix pill with the transcript above it,
 * and finishing (tapping the pill) sends what was said. Enter sends on desktop.
 */
export function Composer({ label, placeholder, onSubmit, disabled, disabledReason, draftKey, autoFocus, withAttachments, onCommand, header, slash, stop, voiceFirst, talkRequests, menuExtra }: ComposerProps) {
  const settings = useSettings();
  const routeVoice = useVoiceCommandRouter();
  const c = useComposer({ submit: onSubmit, draftKey, routeVoice });
  const ptt = usePushToTalk(speechLang(settings), c.addSpoken);
  const voice = voiceMode.use();
  const [talking, setTalking] = useState(false);
  const [typing, setTyping] = useState(false);
  const wasListening = useRef(false);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const inputId = useId();
  const hintId = useId();
  const hasText = c.text.trim().length > 0;
  const canSend = hasText && !c.pending && !disabled;
  const [, navigate] = useLocation();
  const menuId = useId();
  const [menuActive, setMenuActive] = useState(0);
  const [menuDismissed, setMenuDismissed] = useState<string | null>(null);
  const query = disabled ? null : slashQuery(c.text);
  const menuWanted = query !== null && menuDismissed !== c.text;
  const slashData = useSlashItems(menuWanted, slash?.agent ?? settings.agent, slash?.workspaceId ?? settings.workspaceId ?? undefined);
  const matches = menuWanted ? filterSlash(slashData.items, query ?? "") : [];
  const menuOpen = menuWanted && (matches.length > 0 || slashData.loading);
  const active = Math.min(menuActive, Math.max(0, matches.length - 1));
  useEffect(() => setMenuActive(0), [query]);
  // "@" mentions of the project's files and folders, at the caret.
  const [caret, setCaret] = useState(0);
  const mention = disabled || query !== null ? null : mentionQuery(c.text, Math.min(caret, c.text.length));
  const mentionWanted = mention !== null && menuDismissed !== c.text;
  const mentionWs = slash?.workspaceId ?? settings.workspaceId ?? undefined;
  const mentionData = useMentionMatches(mentionWanted, mentionWs, mention?.query ?? "");
  const mentionOpen = mentionWanted && !!mentionWs;
  const mentionActive = Math.min(menuActive, Math.max(0, mentionData.matches.length - 1));
  useEffect(() => setMenuActive(0), [mention?.query]);
  useVoiceHost();
  // Text handed over from elsewhere (a starter on Home): replace the draft, then focus at the end.
  const fill = composerFill.use();
  const lastFill = useRef(0);
  useEffect(() => {
    if (!fill || !draftKey || fill.draftKey !== draftKey || fill.n === lastFill.current) return;
    lastFill.current = fill.n;
    c.edit(fill.text);
    setTyping(true);
    requestAnimationFrame(() => {
      const ta = taRef.current;
      if (!ta) return;
      ta.focus();
      ta.setSelectionRange(fill.text.length, fill.text.length);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fill, draftKey]);
  useAutoGrow(taRef, c.text, MAX_HEIGHT);
  useComposerAutoFocus(taRef, autoFocus ?? false);

  async function send(): Promise<boolean> {
    if (!canSend) return false;
    if (ptt.listening) ptt.stop();
    const pending = withAttachments ? attachmentsStore.get() : [];
    const attachments = pending.flatMap((a) => (a.attachment ? [a.attachment] : []));
    const sent = await c.send(attachments.length ? attachments : undefined, (p) => withFiles(p, pending), libraryIdsOf(pending));
    if (sent && pending.length) clearAttachments();
    return sent;
  }

  function startTalk() {
    if (ptt.dictation.state !== "unsupported") setTalking(true);
    ptt.begin();
  }

  // Hands-free: listen on open, after each spoken reply, and when asked (a tap on the core).
  const talkRef = useRef(startTalk);
  talkRef.current = startTalk;
  const lastPhase = useRef(voice.phase);
  /** A request went out this turn (thinking, a reply): only then does the HUD listen again on its own. */
  const answered = useRef(false);
  useEffect(() => {
    if (!voiceFirst || disabled) return;
    talkRef.current();
    if (!talkRequests) return;
    return talkRequests.subscribe(() => talkRef.current());
  }, [voiceFirst, disabled, talkRequests]);
  useEffect(() => {
    const was = lastPhase.current;
    lastPhase.current = voice.phase;
    if (voice.phase === "thinking" || voice.phase === "replying") answered.current = true;
    if (voice.phase !== "off" || (was !== "replying" && was !== "done")) return;
    // A turn where nothing was said ends in "done" too: that must leave the mic resting, and
    // "Jarvis, ..." heard by the wake word is already a turn of its own.
    const again = answered.current && wakeState.get() !== "heard";
    answered.current = false;
    if (voiceFirst && !disabled && !typing && again) talkRef.current();
  }, [voice.phase, voiceFirst, disabled, typing]);

  const slashCtx: SlashContext = {
    navigate,
    openSearch: () => onCommand?.(),
    openApprovals: openApprovalsSheet,
    setMode: (mode) => updateSettings({ mode }),
    setAgent: (agent) => updateSettings({ agent }),
    talk: startTalk,
    clear: () => c.edit(""),
  };

  /** Jarvis's own commands run here; a skill goes into the field so you can add to it and send. */
  function pick(item: SlashItem) {
    if (item.type === "jarvis") {
      c.edit("");
      item.run(slashCtx);
      return;
    }
    c.edit(`/${item.name} `);
    taRef.current?.focus();
  }

  /** Puts "@path " in place of the typed "@query" and keeps typing after it. */
  function pickMention(path: string) {
    if (!mention) return;
    const next = insertMention(c.text, mention.start, Math.min(caret, c.text.length), path);
    c.edit(next.text);
    setCaret(next.caret);
    requestAnimationFrame(() => {
      const ta = taRef.current;
      if (!ta) return;
      ta.focus();
      ta.setSelectionRange(next.caret, next.caret);
    });
  }

  // Full voice mode: when dictation is over (the pill was tapped, and any transcription is
  // back), send what was said. A refused or failed mic ends it without sending.
  const micFailed = ptt.dictation.state === "denied" || ptt.dictation.state === "error";
  useEffect(() => {
    if (talking && (micFailed || (wasListening.current && !ptt.busy))) {
      setTalking(false);
      if (!micFailed) {
        const said = c.text.trim();
        if (said) lastHeard.set({ text: said, at: Date.now() });
        // Not sent (offline, a refused project): the HUD must not keep showing it as "Thinking".
        void send().then((ok) => {
          if (!ok && said && lastHeard.get()?.text === said) lastHeard.set(null);
        });
      }
    }
    wasListening.current = ptt.busy;
  });

  // Inline dictation keeps the field; everything else spoken (talk, wake word, a voice task
  // running or a reply being read) puts the pill on stage here.
  const dictatingInline = useInlineDictation(ptt.busy, talking, voice.phase);
  if (voice.phase !== "off" && !dictatingInline && !hasNativeVoicePill()) {
    const transcript = (voice.phase === "listening" || voice.phase === "transcribing") && talking ? [c.text, ptt.dictation.interim].filter(Boolean).join(" ") : undefined;
    return <VoiceStage mode={voice.phase} transcript={transcript} message={voice.message} onStop={stopVoice} />;
  }

  if (voiceFirst && !typing && !hasText) {
    return (
      <div className="flex justify-center">
        <button
          type="button"
          onClick={() => setTyping(true)}
          aria-label="Type instead"
          title="Type instead"
          className="pressable inline-flex size-11 items-center justify-center rounded-full text-subtle hover:bg-fg/6 hover:text-fg focus-visible:outline-2 focus-visible:outline-signal"
        >
          <Keyboard className="size-5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      {header}
      <div className={cx("relative rounded-xl bg-surface p-1.5 shadow-float", disabled && "opacity-70")}>
        {mentionOpen ? <MentionMenu id={menuId} items={mentionData.matches} active={mentionActive} loading={mentionData.loading} onPick={pickMention} onHover={setMenuActive} /> : null}
        {menuOpen ? (
          <SlashMenu id={menuId} items={matches} active={active} agent={slashData.agent} agentName={slashData.agentName} loading={slashData.loading && matches.every((m) => m.type === "jarvis")} onPick={pick} onHover={setMenuActive} />
        ) : null}
        {withAttachments ? <AttachmentTray /> : null}
        <ComposerStatus id={hintId} listening={dictatingInline && ptt.listening} holding={ptt.holding} transcribing={dictatingInline && ptt.dictation.state === "transcribing"} message={ptt.message} error={c.error} />
        {dictatingInline && ptt.dictation.interim ? (
          <p className="px-3 pt-2 text-base text-muted" aria-hidden="true">
            {ptt.dictation.interim}
          </p>
        ) : null}
        <div className="flex items-end gap-1">
          <AttachMenu photo={withAttachments ?? false} onCommand={onCommand} extra={menuExtra ?? modeMenuItems(settings.mode)} />
          <ComposerTextarea
            ref={taRef}
            id={inputId}
            label={label}
            value={c.text}
            onChange={c.edit}
            onCaret={setCaret}
            onKeyDown={(e) => {
              const found = mentionData.matches;
              if (mentionOpen && found.length) {
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  const step = e.key === "ArrowDown" ? 1 : -1;
                  return setMenuActive((mentionActive + step + found.length) % found.length);
                }
                if ((e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) || e.key === "Tab") {
                  e.preventDefault();
                  return pickMention(found[mentionActive]!);
                }
              }
              if (mentionOpen && e.key === "Escape") {
                e.preventDefault();
                return setMenuDismissed(c.text);
              }
              if (menuOpen && matches.length) {
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  const step = e.key === "ArrowDown" ? 1 : -1;
                  return setMenuActive((active + step + matches.length) % matches.length);
                }
                if ((e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) || e.key === "Tab") {
                  e.preventDefault();
                  return pick(matches[active]!);
                }
              }
              if (menuOpen && e.key === "Escape") {
                e.preventDefault();
                return setMenuDismissed(c.text);
              }
              sendOnEnter(e, () => void send());
            }}
            onFiles={withAttachments ? (files) => void attachFiles(files) : undefined}
            menu={
              mentionOpen
                ? { id: menuId, open: true, activeId: mentionData.matches.length ? mentionOptionId(menuId, mentionActive) : undefined }
                : { id: menuId, open: menuOpen, activeId: matches.length ? slashOptionId(menuId, active) : undefined }
            }
            placeholder={disabled && disabledReason ? disabledReason : placeholder}
            disabled={disabled}
            describedBy={hintId}
          />
          <MicButton ptt={ptt} disabled={disabled} />
          {/* While a task runs and nothing is typed, the stop button stands alone (as in Claude): no voice-mode button beside it. */}
          {stop && !hasText ? null : (
            <VoiceSendButton
              hasText={hasText}
              canSend={canSend}
              pending={c.pending}
              disabled={disabled}
              onSend={() => void send()}
              onTalk={startTalk}
            />
          )}
          {stop && !hasText ? (
            <button
              type="button"
              aria-label="Stop this task"
              onClick={stop.onStop}
              disabled={stop.pending}
              className="pressable inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-3 text-fg ring-1 ring-line-strong hover:bg-fg/15 disabled:opacity-60 pointer-fine:size-9"
            >
              {stop.pending ? <Loader className="size-4" /> : <Square className="size-3.5 fill-current" strokeWidth={0} aria-hidden="true" />}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
