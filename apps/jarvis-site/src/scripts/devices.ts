/**
 * The phone + desktop tour under the hero. One scripted loop, played by adding state classes to
 * [data-devices] (CSS does the motion). It runs only while on screen, stops with the hero's
 * "Pause the demo" button, and under reduced motion shows one still frame: the approval sheet.
 */
type Step = [ms: number, run: () => void];

export function startDevices(): void {
  const root = document.querySelector<HTMLElement>("[data-devices]");
  if (!root) return;
  const typed = root.querySelector<HTMLElement>("[data-typed]")!;
  const finger = root.querySelector<HTMLElement>("[data-finger]")!;
  const screen = root.querySelector<HTMLElement>(".screen")!;
  const steps = [...root.querySelectorAll<HTMLElement>(".steps li")];
  const words = root.querySelector(".p-new b")?.textContent ?? "";

  // Fit each fixed-size device into its column.
  const fits = [...root.querySelectorAll<HTMLElement>("[data-fit]")];
  const fit = () => fits.forEach((f) => f.style.setProperty("--s", String(Math.min(1, f.clientWidth / Number(f.dataset.fit)))));
  new ResizeObserver(fit).observe(root);
  fit();

  const on = (...c: string[]) => root.classList.add(...c.map((x) => `s-${x}`));
  const lit = (name: string) => steps.forEach((s) => s.classList.toggle("on", s.dataset.step === name));
  const line = (n: number, done: boolean) => root.querySelector(`.log [data-line="${n}"]`)?.classList.toggle("ok", done);
  /** A fingertip on the phone screen at a point given in screen pixels. */
  const touch = (sel: string, down: boolean) => {
    const el = root.querySelector<HTMLElement>(sel);
    if (!el) return;
    const a = el.getBoundingClientRect();
    const b = screen.getBoundingClientRect();
    const s = b.width / screen.offsetWidth || 1;
    finger.style.left = `${(a.left + a.width / 2 - b.left) / s}px`;
    finger.style.top = `${(a.top + a.height / 2 - b.top) / s}px`;
    finger.classList.toggle("down", down);
  };
  const reset = () => {
    root.className = root.className.replace(/\bs-\S+/g, "").trim();
    root.querySelectorAll(".log li").forEach((l) => l.classList.remove("ok"));
    typed.textContent = "";
    finger.classList.remove("down");
  };

  const typing: Step[] = [...words].map((_, i) => [55, () => void (typed.textContent = words.slice(0, i + 1))]);
  const script: Step[] = [
    [900, () => (lit("say"), touch(".mic", true), on("press"))],
    [180, () => (touch(".mic", false), on("listen"))],
    ...typing,
    [900, () => root.classList.remove("s-listen", "s-press")],
    [500, () => (typed.textContent = "", lit("work"), on("task"))],
    [500, () => on("l1")],
    [900, () => (line(1, true), on("l2"))],
    [1000, () => (line(2, true), on("l3"))],
    [1300, () => (line(3, true), on("card"))],
    [500, () => (lit("approve"), on("notify"))],
    [1100, () => touch(".notif", true)],
    [160, () => (touch(".notif", false), on("sheet"))],
    [900, () => (touch(".hold", true), on("hold"))],
    [1350, () => (touch(".hold", false), on("allowed"))],
    [800, () => on("closed")],
    [400, () => on("done")],
    [1800, () => on("fade")],
    [2200, reset],
  ];

  let i = 0;
  let timer = 0;
  let playing = false;
  const tick = () => {
    const [, run] = script[i]!;
    run();
    i = (i + 1) % script.length;
    timer = window.setTimeout(tick, script[i]![0]);
  };
  const play = () => {
    if (playing) return;
    playing = true;
    timer = window.setTimeout(tick, script[i]![0]);
  };
  const pause = () => {
    playing = false;
    clearTimeout(timer);
  };

  const still = () => {
    pause();
    reset();
    lit("approve");
    on("task", "l1", "l2", "l3", "card", "sheet");
    line(1, true);
    line(2, true);
    line(3, true);
  };
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let inView = false;
  let userPaused = false;
  const sync = () => (reduce.matches ? still() : inView && !userPaused && !document.hidden ? play() : pause());
  new IntersectionObserver(([e]) => ((inView = !!e?.isIntersecting), sync()), { threshold: 0.25 }).observe(root);
  document.addEventListener("visibilitychange", sync);
  document.addEventListener("jarvis:motion", (e) => ((userPaused = (e as CustomEvent<{ paused: boolean }>).detail.paused), sync()));
  reduce.addEventListener("change", () => (reset(), (i = 0), sync()));
  sync();
}
