/**
 * Page behaviour outside the hero: tabs, copy buttons, the OS guess for Install, and the one
 * restrained scroll motion (section titles rise in once; the how-it-works wire carries a packet).
 * Everything is visible without JS; motion only runs with prefers-reduced-motion: no-preference.
 */
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { initTabs } from "./tabs";
import { initCopyButtons, type CopyLabels } from "./copy-button";

gsap.registerPlugin(ScrollTrigger);

export function startPage(labels: CopyLabels): void {
  for (const list of document.querySelectorAll<HTMLElement>("[data-tabs]")) {
    const go = initTabs(list);
    if (list.hasAttribute("data-os-tabs")) {
      const ua = navigator.userAgent;
      if (/Windows/i.test(ua)) go("os-tab-windows");
      else if (/Linux|X11/i.test(ua) && !/Android/i.test(ua)) go("os-tab-linux");
    }
  }
  initCopyButtons(labels);

  // The hero's pause button stops the wire loop too (WCAG 2.2.2); the state outlives a matchMedia re-run.
  let userPaused = false;
  let syncWire: () => void = () => {};
  document.addEventListener("jarvis:motion", (e) => {
    userPaused = (e as CustomEvent<{ paused: boolean }>).detail.paused;
    syncWire();
  });

  const mm = gsap.matchMedia();
  mm.add("(prefers-reduced-motion: no-preference)", () => {
    for (const el of gsap.utils.toArray<HTMLElement>("[data-reveal]")) {
      gsap.from(el, { y: 18, autoAlpha: 0, duration: 0.7, ease: "power3.out", scrollTrigger: { trigger: el, start: "top 88%", once: true } });
    }
    // A packet travels computer -> phone along the dotted wires, then back.
    const dots = gsap.utils.toArray<HTMLElement>(".wire span");
    if (dots.length) {
      const tl = gsap.timeline({ repeat: -1, repeatDelay: 1.2, paused: true });
      const pass = (list: HTMLElement[]) =>
        list.forEach((d, i) => {
          tl.call(() => d.classList.add("lit"), [], i * 0.045);
          tl.call(() => d.classList.remove("lit"), [], i * 0.045 + 0.18);
        });
      pass(dots);
      tl.addLabel("back", "+=0.9");
      const back = [...dots].reverse();
      back.forEach((d, i) => {
        tl.call(() => d.classList.add("lit"), [], `back+=${i * 0.045}`);
        tl.call(() => d.classList.remove("lit"), [], `back+=${i * 0.045 + 0.18}`);
      });
      let inView = false;
      syncWire = () => void (inView && !userPaused ? tl.play() : tl.pause());
      ScrollTrigger.create({ trigger: "#how", start: "top 80%", end: "bottom top", onToggle: (self) => { inView = self.isActive; syncWire(); } });
      return () => { syncWire = () => {}; };
    }
  });
}
