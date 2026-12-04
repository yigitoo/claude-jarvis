/**
 * The hero: a scripted demo of the app's voice pill, driven by one GSAP timeline.
 *
 * The dot field is the app's own simulation and renderer (apps/jarvis-app/src/features/voice/pill),
 * which are ported from Hex by Christopher Langton (https://github.com/anomalyco/hex), MIT; see
 * NOTICE.md in the repository. This file only scripts the phases, sizes the plate and feeds it a
 * level: a synthetic voice while the caption is "spoken", plus your pointer when it comes near.
 *
 * Plays only while on screen and the tab is visible; with reduced motion it draws one still frame.
 */
import { gsap } from "gsap";
import { SplitText } from "gsap/SplitText";
import { SILENT_DB } from "@pill/autoLevel";
import { createPillRenderer, type PillRenderer } from "@pill/pillRenderer";
import { DEFAULT_TUNING, demoLoudness, Scope, type Frame } from "@pill/scope";

gsap.registerPlugin(SplitText);

type Mode = "listening" | "transcribing" | "thinking" | "done" | "hidden";

const STAGES: Record<Mode, Pick<Frame, "stage" | "look" | "visible">> = {
  listening: { stage: "recording", visible: true },
  transcribing: { stage: "processing", look: "sweep", visible: true },
  thinking: { stage: "processing", look: "flow", visible: true },
  done: { stage: "done", visible: true },
  hidden: { stage: "done", visible: false },
};

const TUNING = { ...DEFAULT_TUNING };

export function startHero(): void {
  const root = document.querySelector<HTMLElement>("[data-hero]");
  const canvas = root?.querySelector<HTMLCanvasElement>("[data-pill]");
  const plate = root?.querySelector<HTMLElement>("[data-plate]");
  const zone = root?.querySelector<HTMLElement>("[data-pill-zone]");
  if (!root || !canvas || !plate || !zone) return;
  const $ = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const transcript = $("[data-transcript]");
  const status = $("[data-status]");
  const rec = $("[data-rec]");
  const glow = $("[data-glow]");
  const card = $("[data-card]");
  const hold = $("[data-hold]");
  const holdLabel = $("[data-hold-label]");
  const result = $("[data-result]");
  const labels = $("[data-labels]").dataset;
  const block = [transcript, zone, status.parentElement!];

  const sim = new Scope(TUNING);
  let renderer: PillRenderer | null = null;
  let scale = 4;
  let mode: Mode = "hidden";
  let speaking = false;
  let clock = 0;
  let near = 0; // pointer proximity, 0..1
  let reduce = false;
  // The pause button's state outlives a matchMedia re-run, so the button and the loop agree.
  let userPaused = false;
  let syncMotion: () => void = () => {};
  const toggle = root.querySelector<HTMLButtonElement>("[data-motion-toggle]");
  const toggleLabel = toggle?.querySelector<HTMLElement>("[data-motion-label]");
  // WCAG 2.2.2: a visible control stops the loop (and the how-it-works wire, via the event).
  // The label carries the state ("Pause the demo" / "Play the demo"); no aria-pressed as well.
  toggle?.addEventListener("click", () => {
    userPaused = !userPaused;
    toggle.dataset.paused = String(userPaused);
    if (toggleLabel) toggleLabel.textContent = (userPaused ? toggle.dataset.play : toggle.dataset.pause) ?? "";
    document.dispatchEvent(new CustomEvent("jarvis:motion", { detail: { paused: userPaused } }));
    syncMotion();
  });

  const size = () => {
    const room = zone.clientWidth || root.clientWidth;
    scale = Math.max(2.4, Math.min(5.2, (room * 0.9) / TUNING.width));
    const layout = { scale, tuning: TUNING };
    renderer = createPillRenderer(canvas, layout);
    canvas.style.width = `${TUNING.width * scale}px`;
    canvas.style.height = `${TUNING.height * scale}px`;
    root.style.setProperty("--pill-h", `${TUNING.height * scale}px`);
  };

  const loudness = (): number => {
    if (mode !== "listening") return SILENT_DB;
    const voice = speaking ? demoLoudness(clock) : -58;
    // The pointer talks too: closer is louder, with a syllable-like flutter so the braid moves.
    const flutter = 0.6 + 0.4 * Math.sin(clock * 27) * Math.sin(clock * 7.3);
    const hand = near > 0.02 ? -58 + 30 * near * flutter : -120;
    return Math.max(voice, hand);
  };

  const frame = (dt: number) => {
    clock += dt;
    sim.advance(dt, { ...STAGES[mode], reduceMotion: reduce, loudness: loudness() });
    const pose = sim.pose();
    plate.style.width = `${pose.width * scale}px`;
    plate.style.opacity = String(pose.opacity);
    plate.style.transform = `scale(${pose.scale})`;
    plate.style.filter = pose.softness > 0.02 ? `blur(${pose.softness * scale}px)` : "";
    glow.style.opacity = String(Math.min(1, 0.25 + pose.glow * 1.4) * pose.opacity);
    renderer?.draw(sim, pose);
  };

  const tick = (_time: number, deltaMs: number) => frame(Math.min(deltaMs, 100) / 1000);

  size();
  new ResizeObserver(() => {
    size();
    if (reduce) still();
  }).observe(zone);

  const setStatus = (text: string | undefined, live = false) => {
    status.textContent = text ?? "";
    gsap.set(rec, { opacity: live ? 1 : 0 });
  };

  // How far the transcript, pill and status rise so the status clears the card; on small
  // screens the transcript fades out when it would leave the stage.
  const GAP = 14;
  const statusLine = status.parentElement!;
  const lift = () => Math.min(0, card.offsetTop - GAP - (statusLine.offsetTop + statusLine.offsetHeight));
  const transcriptGone = () => (transcript.offsetTop + lift() < 0 ? 0 : 1);

  /** One still frame: the request heard, the braid lit, the card waiting. */
  function still() {
    reduce = true;
    mode = "listening";
    speaking = true;
    for (let i = 0; i < 100; i++) frame(1 / 60);
    gsap.set([transcript, card], { autoAlpha: 1 });
    gsap.set(block, { y: lift() });
    gsap.set(transcript, { autoAlpha: transcriptGone() });
    setStatus(labels.waiting);
  }

  const split = new SplitText(transcript, { type: "chars,words" });

  const mm = gsap.matchMedia();
  mm.add({ motion: "(prefers-reduced-motion: no-preference)", reduced: "(prefers-reduced-motion: reduce)" }, (ctx) => {
    if (ctx.conditions?.reduced) {
      still();
      return;
    }
    reduce = false;
    const tl = gsap.timeline({ repeat: -1, defaults: { ease: "power2.out" } });
    tl.call(() => {
      mode = "listening";
      speaking = false;
      gsap.set(split.chars, { autoAlpha: 0 });
      gsap.set(transcript, { autoAlpha: 1 });
      gsap.set([card, result], { autoAlpha: 0, y: 0 });
      gsap.set(block, { y: 0 });
      gsap.set(hold, { scaleX: 0 });
      holdLabel.textContent = labels.allow ?? "";
      setStatus(labels.listening, true);
    })
      .call(() => { speaking = true; }, [], 0.5)
      .to(split.chars, { autoAlpha: 1, duration: 0.01, stagger: 0.085, ease: "none" }, 0.6)
      .call(() => { speaking = false; }, [], ">0.5")
      .call(() => { mode = "transcribing"; setStatus(labels.transcribing); }, [], ">0.35")
      .call(() => { mode = "thinking"; setStatus(labels.thinking); }, [], ">1.1")
      .addLabel("ask", ">1.5")
      .call(() => setStatus(labels.waiting), [], "ask")
      .to(block, { y: lift, duration: 0.6, ease: "power3.inOut" }, "ask")
      .to(transcript, { autoAlpha: transcriptGone, duration: 0.3 }, "ask")
      .fromTo(card, { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: "power3.out" }, "ask+=0.1")
      .to(hold, { scaleX: 1, duration: 1.3, ease: "none" }, "ask+=1.5")
      .call(() => { holdLabel.textContent = labels.allowed ?? ""; }, [], ">")
      .to(card, { autoAlpha: 0, y: 30, duration: 0.45, ease: "power2.in" }, ">0.5")
      .to(block, { y: 0, duration: 0.6, ease: "power3.inOut" }, "<0.1")
      .to(transcript, { autoAlpha: 1, duration: 0.3 }, "<0.2")
      .call(() => setStatus(labels.thinking), [], "<")
      .call(() => { mode = "done"; }, [], ">0.9")
      .call(() => { mode = "hidden"; setStatus(labels.done); }, [], ">0.12")
      .to(transcript, { autoAlpha: 0, duration: 0.3 }, "<")
      .fromTo(result, { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.5 }, ">0.2")
      .to(result, { autoAlpha: 0, duration: 0.4, ease: "power2.in" }, ">2.6")
      .call(() => setStatus(""), [], "<")
      .to({}, { duration: 0.5 });

    // Screenshot scripts seek this to fixed points of the loop.
    (window as unknown as { __jarvisHero?: gsap.core.Timeline }).__jarvisHero = tl;
    let onScreen = true;
    const sync = () => {
      const run = onScreen && !document.hidden && !userPaused;
      if (run) {
        tl.play();
        gsap.ticker.add(tick);
      } else {
        tl.pause();
        gsap.ticker.remove(tick);
      }
    };
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? true;
      sync();
    });
    io.observe(root);
    document.addEventListener("visibilitychange", sync);

    const onMove = (e: PointerEvent) => {
      const r = plate.getBoundingClientRect();
      const d = Math.hypot(e.clientX - (r.left + r.width / 2), (e.clientY - (r.top + r.height / 2)) * 1.6);
      near = Math.max(0, 1 - d / Math.max(260, r.width * 0.8));
    };
    const onLeave = () => { near = 0; };
    syncMotion = sync;
    window.addEventListener("pointermove", onMove, { passive: true });
    root.addEventListener("pointerleave", onLeave);
    sync();

    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerleave", onLeave);
      syncMotion = () => {};
      gsap.ticker.remove(tick);
    };
  });
}
