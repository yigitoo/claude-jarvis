// jarvis.yigito.com - progressive enhancement only. Without this file every install
// section is visible and every link works.
(function () {
  "use strict";

  var doc = document;
  var root = doc.documentElement;
  root.classList.add("js");

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var live = doc.querySelector("[data-live]");

  function announce(msg) {
    if (!live) return;
    live.textContent = "";
    // A new text node after a tick makes screen readers repeat identical messages.
    setTimeout(function () { live.textContent = msg; }, 30);
  }

  // ---------- OS detection ----------
  // Returns "macos" | "windows" | "linux" | "ios" | "android" | "".
  function detectOS() {
    var uad = navigator.userAgentData;
    var p = uad && typeof uad.platform === "string" ? uad.platform.toLowerCase() : "";
    if (p) {
      if (p === "android") return "android";
      if (p === "ios" || p === "ipados") return "ios";
      if (p === "macos") return "macos";
      if (p === "windows") return "windows";
      if (p === "linux" || p === "chrome os" || p === "chromeos") return "linux";
    }
    var ua = navigator.userAgent || "";
    if (/android/i.test(ua)) return "android";
    if (/iphone|ipad|ipod/i.test(ua)) return "ios";
    // iPadOS asks for the desktop site and reports itself as a Mac with touch.
    if (/macintosh|mac os x/i.test(ua)) return navigator.maxTouchPoints > 1 ? "ios" : "macos";
    if (/windows/i.test(ua)) return "windows";
    if (/linux|x11|cros/i.test(ua)) return "linux";
    return "";
  }

  var OS_LABEL = { macos: "macOS", windows: "Windows", linux: "Linux", ios: "iPhone", android: "Android" };
  var os = detectOS();
  var isPhone = os === "ios" || os === "android";
  var defaultTab = isPhone ? "phone" : os || "macos";

  // ---------- tabs (roving tabindex, automatic activation) ----------
  var tablist = doc.querySelector("[data-tablist]");
  var tabs = tablist ? Array.prototype.slice.call(tablist.querySelectorAll('[role="tab"]')) : [];

  function idOf(tab) { return tab.id.replace(/^tab-/, ""); }

  function select(name, focus) {
    var found = false;
    tabs.forEach(function (tab) {
      var on = idOf(tab) === name;
      if (on) found = true;
      tab.setAttribute("aria-selected", on ? "true" : "false");
      tab.tabIndex = on ? 0 : -1;
      var panel = doc.getElementById(tab.getAttribute("aria-controls"));
      if (panel) panel.hidden = !on;
      if (on && focus) tab.focus();
    });
    return found;
  }

  if (tabs.length) {
    tablist.hidden = false;
    // Without JS the panels are plain sections; the tab roles only exist when tabs work.
    tabs.forEach(function (tab) {
      var panel = doc.getElementById(tab.getAttribute("aria-controls"));
      if (!panel) return;
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", tab.id);
      panel.tabIndex = 0;
    });
    tabs.forEach(function (tab, i) {
      tab.addEventListener("click", function () { select(idOf(tab), false); });
      tab.addEventListener("keydown", function (e) {
        var next = null;
        if (e.key === "ArrowRight") next = tabs[(i + 1) % tabs.length];
        else if (e.key === "ArrowLeft") next = tabs[(i - 1 + tabs.length) % tabs.length];
        else if (e.key === "Home") next = tabs[0];
        else if (e.key === "End") next = tabs[tabs.length - 1];
        if (next) {
          e.preventDefault();
          select(idOf(next), true);
        }
      });
    });

    var hashTab = function () { return (location.hash.match(/^#install-(macos|linux|windows|phone)$/) || [])[1]; };
    select(hashTab() || defaultTab, false);
    window.addEventListener("hashchange", function () {
      var t = hashTab();
      if (t) select(t, false);
    });

    // In-page links such as "follow the Linux steps" switch tabs.
    doc.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("[data-tab-link]");
      if (!a) return;
      e.preventDefault();
      select(a.getAttribute("data-tab-link"), true);
      if (history.replaceState) history.replaceState(null, "", "#install-" + a.getAttribute("data-tab-link"));
    });

    var detected = doc.querySelector("[data-detected]");
    if (detected && os) {
      detected.textContent = isPhone
        ? "You are on " + OS_LABEL[os] + ". Jarvis itself runs on a computer, so start there; the Phone tab covers your side."
        : "Your browser says " + OS_LABEL[os] + ". Pick another tab if that is wrong.";
      detected.hidden = false;
    }
  }

  // ---------- hero call to action ----------
  var cta = doc.querySelector("[data-cta]");
  if (cta && os) {
    cta.textContent = "Install for " + OS_LABEL[os];
    cta.setAttribute("href", "#install-" + defaultTab);
    cta.addEventListener("click", function () { select(defaultTab, false); });
  }

  // ---------- copy buttons ----------
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = doc.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      doc.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = doc.execCommand("copy"); } catch (err) { ok = false; }
      doc.body.removeChild(ta);
      ok ? resolve() : reject(new Error("copy failed"));
    });
  }

  Array.prototype.forEach.call(doc.querySelectorAll("pre.cmd"), function (pre, n) {
    var wrap = doc.createElement("div");
    wrap.className = "cmd-wrap";
    pre.parentNode.insertBefore(wrap, pre);
    wrap.appendChild(pre);
    var code = pre.querySelector("code");
    if (!code.id) code.id = "cmd-" + (n + 1);
    pre.tabIndex = 0; // scrollable region must be reachable by keyboard
    pre.setAttribute("aria-label", "Command");

    var btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "copy";
    btn.textContent = "Copy";
    btn.setAttribute("aria-describedby", code.id);
    var timer = 0;
    btn.addEventListener("click", function () {
      copyText(code.textContent.replace(/\s+$/, "")).then(function () {
        btn.textContent = "Copied";
        btn.setAttribute("data-state", "done");
        announce("Copied");
      }, function () {
        btn.textContent = "Select and copy";
        announce("Could not copy. Select the command and copy it.");
      });
      clearTimeout(timer);
      timer = setTimeout(function () {
        btn.textContent = "Copy";
        btn.removeAttribute("data-state");
      }, 2000);
    });
    wrap.appendChild(btn);
  });

  // ---------- "send this page to your computer" ----------
  var share = doc.querySelector("[data-share]");
  if (share) {
    var url = "https://jarvis.yigito.com/#install";
    var canShare = typeof navigator.share === "function";
    share.textContent = canShare ? "Share this page" : "Copy link to this page";
    share.hidden = false;
    share.addEventListener("click", function () {
      if (canShare) {
        navigator.share({ title: "Jarvis install", url: url }).catch(function () {});
      } else {
        copyText(url).then(function () { announce("Link copied"); share.textContent = "Link copied"; }, function () {});
      }
    });
  }

  // ---------- voice pill: 48x7 dot matrix, like the app ----------
  var pillBtn = doc.querySelector("[data-pill]");
  var canvas = pillBtn && pillBtn.querySelector("canvas");
  if (canvas && canvas.getContext) {
    var COLS = 48, ROWS = 7;
    var ctx = canvas.getContext("2d");
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    var W = 220, H = 52;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.scale(dpr, dpr);
    var padX = 26, padY = 11;
    var stepX = (W - padX * 2) / (COLS - 1);
    var stepY = (H - padY * 2) / (ROWS - 1);
    var levels = new Float32Array(COLS);
    var paused = false, visible = true, raf = 0, t0 = 0;

    // Smooth synthetic "replying" waveform: a few slow sines under a centre-weighted envelope.
    function target(t, c) {
      var x = c / (COLS - 1);
      var env = Math.pow(Math.sin(Math.PI * x), 1.4);
      var w = 0.55 * Math.sin(t * 2.1 + x * 9.0) + 0.3 * Math.sin(t * 3.3 - x * 14.0) + 0.15 * Math.sin(t * 5.7 + x * 23.0);
      var breathe = 0.55 + 0.45 * Math.sin(t * 0.9);
      return Math.max(0, Math.min(1, env * (0.35 + 0.65 * Math.abs(w)) * breathe));
    }

    function draw(t) {
      ctx.clearRect(0, 0, W, H);
      var mid = (ROWS - 1) / 2;
      for (var c = 0; c < COLS; c++) {
        levels[c] += (target(t, c) - levels[c]) * 0.18;
        var reach = levels[c] * (mid + 0.6);
        for (var r = 0; r < ROWS; r++) {
          var d = Math.abs(r - mid);
          var on = d === 0 ? Math.max(0.28, Math.min(1, reach + 0.25)) : Math.max(0, Math.min(1, reach - d + 0.6));
          var g = Math.round(58 + (250 - 58) * on);
          ctx.fillStyle = "rgb(" + g + "," + g + "," + g + ")";
          ctx.beginPath();
          ctx.arc(padX + c * stepX, padY + r * stepY, 1.25, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    function frame(now) {
      if (!t0) t0 = now;
      draw((now - t0) / 1000);
      raf = requestAnimationFrame(frame);
    }
    function stop() { cancelAnimationFrame(raf); raf = 0; }
    function start() {
      if (raf || paused || !visible || doc.hidden || reduceMotion.matches) return;
      raf = requestAnimationFrame(frame);
    }
    function still() {
      // One calm frame: a settled waveform.
      for (var i = 0; i < 40; i++) draw(1.2);
    }

    still();
    start();

    pillBtn.addEventListener("click", function () {
      paused = !paused;
      pillBtn.setAttribute("aria-pressed", paused ? "true" : "false");
      pillBtn.setAttribute("aria-label", paused ? "Play the voice pill animation" : "Pause the voice pill animation");
      if (paused) stop(); else start();
    });
    doc.addEventListener("visibilitychange", function () { doc.hidden ? stop() : start(); });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        visible ? start() : stop();
      }).observe(pillBtn);
    }
    var onMotionChange = function () { if (reduceMotion.matches) { stop(); still(); } else start(); };
    if (reduceMotion.addEventListener) reduceMotion.addEventListener("change", onMotionChange);
  }
})();
