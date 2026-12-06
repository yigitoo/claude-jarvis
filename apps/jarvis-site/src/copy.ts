/**
 * Every user-facing string on jarvis.yigito.com, keyed as in the copy deck
 * (docs/superskill/site/copy-deck.md). Change copy there first, then here; `bun test` fails when
 * the two disagree. Components render keys; they never hold marketing text of their own.
 */
export const INSTALL_SH = "curl -fsSL https://jarvis.yigito.com/install.sh | sh";
export const INSTALL_PS1 = "irm https://jarvis.yigito.com/install.ps1 | iex";
export const REPO = "https://github.com/yigitoo/claude-jarvis";
const BLOB = `${REPO}/blob/main`;

export const copy = {
  "home.meta.title": "Jarvis - talk to the coding agent on your computer",
  "home.meta.description":
    "Jarvis runs Claude Code, Codex, Gemini CLI or OpenCode on your own computer. Talk to it from your phone over Tailscale and approve each risky step. Open source, MIT.",
  "home.meta.og_image_alt": "Jarvis: the ember dot-matrix voice pill on an oxblood field, with the line 'Say the task. Approve the push.'",

  "home.nav.how": "How it works",
  "home.nav.app": "The app",
  "home.nav.safety": "Safety",
  "home.nav.skills": "Skills",
  "home.nav.github": "GitHub",
  "home.nav.install": "Install",
  "home.nav.skip": "Skip to content",

  "home.hero.headline": "Say the task. Approve the push.",
  "home.hero.subheadline": "Your coding agent runs on your computer. You talk to it from your phone, and every risky step waits for your thumb.",
  "home.hero.install_label": "Install on macOS or Linux",
  "home.hero.cta_secondary": "Read the code on GitHub",
  "home.hero.risk_reducer": "No release is tagged yet: the script builds from source, then `jarvis setup` asks a few questions.",
  "home.hero.demo_note": "A scripted demo. Move your pointer close to the pill to talk.",
  "home.hero.demo_alt":
    "Animated demo of the Jarvis voice pill. The spoken request 'Jarvis, ship the docs fix' is heard, written down and worked on. A high-risk card asks to run git push origin docs-fix, the user holds Allow, and the task finishes.",
  "home.hero.demo_transcript": "Jarvis, ship the docs fix",
  "home.hero.demo_listening": "Listening",
  "home.hero.demo_transcribing": "Writing it down",
  "home.hero.demo_thinking": "Working",
  "home.hero.demo_waiting": "Waiting for you",
  "home.hero.demo_done": "Done",
  "home.hero.demo_card_risk": "High risk",
  "home.hero.demo_card_tool": "Bash",
  "home.hero.demo_card_command": "Run: git push origin docs-fix",
  "home.hero.demo_card_reason": "git push sends code off this computer",
  "home.hero.demo_card_deny": "Deny",
  "home.hero.demo_card_allow": "Hold to allow",
  "home.hero.demo_card_allowed": "Allowed",
  "home.hero.motion_pause": "Pause the demo",
  "home.hero.motion_play": "Play the demo",
  "home.hero.demo_result": "Pushed docs-fix. Two files changed, tests passed.",

  "home.copy.button": "Copy",
  "home.copy.done": "Copied",
  "home.copy.failed": "Select and copy",
  "home.copy.announce": "Command copied to the clipboard.",
  "home.copy.failed_announce": "Could not copy. The command is selected; press Ctrl+C or Cmd+C.",

  "home.devices.eyebrow": "Phone and computer",
  "home.devices.headline": "Say it on your phone. Watch it work on your computer.",
  "home.devices.alt":
    "Animated demo of the phone app and the desktop app side by side. On the phone you say 'Ship the docs fix'. The desktop app shows the agent reading and editing files and running the tests. The phone gets a high-risk request to run git push, you hold Allow, and both screens show the task done.",
  "home.devices.step_say": "Say it",
  "home.devices.step_work": "It works on your computer",
  "home.devices.step_approve": "Hold to approve",
  "home.devices.task": "Ship the docs fix",
  "home.devices.task_meta": "Claude Code · site",
  "home.devices.running": "Running",
  "home.devices.compose": "Ask Jarvis",
  "home.devices.recent_1": "Fix the flaky login test",
  "home.devices.recent_2": "Weekly dependency report",
  "home.devices.line_read": "Read docs/install.md",
  "home.devices.line_edit": "Edit README.md",
  "home.devices.line_test": "Bash npm test",
  "home.devices.line_passed": "12 passed",
  "home.devices.notify": "Needs approval",
  "home.devices.allowed_from": "Allowed from iPhone",
  "home.devices.result": "Pushed docs-fix. Two files changed, tests passed.",
  "home.devices.today": "Today",
  "home.devices.sidebar_new": "New chat",
  "home.devices.sidebar_search": "Search",
  "home.devices.sidebar_projects": "Projects",
  "home.devices.sidebar_scheduled": "Scheduled",
  "home.devices.sidebar_recents": "Recents",

  "home.how.headline": "There is no Jarvis server.",
  "home.how.body": "Three things you already own, joined by your own private network.",
  "home.how.computer_title": "Your computer",
  "home.how.computer_body": "The `jarvis` daemon listens on `127.0.0.1` and runs your coding agent in the folders you allowed.",
  "home.how.tailnet_title": "Your tailnet",
  "home.how.tailnet_body": "`tailscale serve` gives it an HTTPS address only your devices can reach. Never `funnel`.",
  "home.how.phone_title": "Your phone",
  "home.how.phone_body": "Scan a one-time QR code, add the app to your Home Screen, and talk.",

  "home.app.headline": "The app, at the size you will use it.",
  "home.app.body": "Real screens from the phone and desktop app, in your colour scheme.",
  "home.app.tab_approvals": "Approvals",
  "home.app.tab_reports": "Live reports",
  "home.app.tab_voice": "Voice",
  "home.app.tab_brain": "Brain",
  "home.app.tab_gestures": "Gestures",
  "home.app.approvals_title": "Risky steps wait for your thumb.",
  "home.app.approvals_body":
    "Pushes, deletes, installs and secret files become a card with the exact command and the reason. On high risk, Deny is the default and Allow needs a hold.",
  "home.app.approvals_alt":
    "Approvals sheet on a phone: a high-risk card for git push --force origin main with Deny and Hold to allow, and a medium-risk npm install card with Deny and Allow.",
  "home.app.reports_title": "Ask for a report. Watch it being written.",
  "home.app.reports_body":
    "Documents, tables and charts the agent makes open beside the task as they are written, on the phone and the desktop. Every version is kept.",
  "home.app.reports_alt":
    "Desktop app: the finished task 'Weekly engineering report' with four artifacts, and a 'Commits by area' bar chart open beside it.",
  "home.app.voice_title": "Push to talk, or say \"Jarvis\".",
  "home.app.voice_body":
    "Your computer transcribes speech with whisper.cpp, Turkish included; Parakeet is an optional English engine, and the browser's own recognition is the fallback. Replies are spoken by the browser, or by Kokoro on Apple-silicon Macs, which has no Turkish voice.",
  "home.app.voice_alt":
    "Phone home screen in voice mode: a high-risk approval card at the top, the spoken sentence 'Summarize yesterday's commits and open a PR for the docs fix', and the ember voice pill listening.",
  "home.app.brain_title": "One memory for every assistant.",
  "home.app.brain_body":
    "Plain Markdown pages with `[[wikilinks]]` in `~/.jarvis/brain`. Each task writes back its decisions; Claude Code, Codex or Cursor read the same pages over MCP.",
  "home.app.brain_alt": "A brain page titled 'Connectivity: Tailscale only' with its decision text and a Linked from list.",
  "home.app.gestures_title": "Thumbs up, music plays.",
  "home.app.gestures_body":
    "Bind actions on the computer, like opening an app or a URL, to a tap, a phrase or a hand gesture. Recognition runs on the phone; frames never leave it.",
  "home.app.gestures_alt": "Gestures screen: gesture control off, the camera preview, and bindings such as Open palm to Play / pause.",

  "home.safety.headline": "What it may do without asking.",
  "home.safety.body":
    "With Claude Code, every tool call goes through Jarvis policy before it runs. Codex, Gemini CLI and OpenCode run in their own sandbox modes and cannot be approved step by step.",
  "home.safety.col_action": "Step",
  "home.safety.col_examples": "For example",
  "home.safety.col_result": "What happens",
  "home.safety.low_action": "Reading and searching in the folder",
  "home.safety.low_examples": "ls, grep, git status, git diff",
  "home.safety.low_result": "Runs.",
  "home.safety.medium_action": "File edits in the folder, installs, unknown commands",
  "home.safety.medium_examples": "Edit src/app.ts, npm install -D @types/node",
  "home.safety.medium_result": "Asks your phone. In build mode, `autoApproveMedium` lets file edits and known-safe commands run.",
  "home.safety.high_action": "Pushes, deletes, network, secrets",
  "home.safety.high_examples": "git push, rm -rf, curl, sudo, .env, writes outside the folder",
  "home.safety.high_result": "Always asks. Deny is the default, Allow needs a hold, nothing is remembered.",
  "home.safety.timeout_action": "No answer",
  "home.safety.timeout_examples": "You are asleep",
  "home.safety.timeout_result": "Denied after 10 minutes.",
  "home.safety.net_label": "Network",
  "home.safety.net_value": "Binds `127.0.0.1`. Reachable only through `tailscale serve`, on your tailnet. No public port, no relay, no funnel.",
  "home.safety.devices_label": "Devices",
  "home.safety.devices_value": "Pairing codes are single use and expire in 5 minutes. Tokens are stored as hashes; `jarvis devices revoke` cuts a phone off.",
  "home.safety.folders_label": "Folders",
  "home.safety.folders_value": "Workspaces can only be added from the computer's own command line, never from the phone.",
  "home.safety.more": "Threat model and residual risks",

  "home.skills.headline": "63 skills behind every task.",
  "home.skills.body":
    "Tasks run with superskill, a skill pack that works like a small product team. It sizes the work, writes the brief and the plan, and calls nothing done without the output that proves it.",
  "home.skills.gates": "You decide at three gates: approve the brief, freeze the plan, ship the release.",
  "home.skills.install_label": "Only want the skills? Any agent that reads SKILL.md:",
  "home.skills.more": "Every install option",
  "home.skills.browse": "Browse the skills",

  "home.install.headline": "One command on your computer.",
  "home.install.body": "Run it where your code and your coding agent live. Your phone only opens it.",
  "home.install.options_summary": "Setup and options",
  "home.install.tab_macos": "macOS",
  "home.install.tab_linux": "Linux",
  "home.install.tab_windows": "Windows",
  "home.install.windows_badge": "experimental",
  "home.install.steps_title": "What the script does",
  "home.install.step_1": "Installs what is missing: Node.js 20+ into `~/.jarvis/node` (checksum verified, nothing system-wide), git, and the Claude Code CLI.",
  "home.install.step_win_1": "Checks for Node.js 20 or newer, git and npm, and prints the fix if one is missing.",
  "home.install.step_2": "Clones Jarvis into `~/.jarvis/app`, or updates it.",
  "home.install.step_3": "Installs dependencies and builds the daemon and the phone app.",
  "home.install.step_4": "Adds a `jarvis` command in `~/.local/bin` and puts it on your PATH.",
  "home.install.step_5": "Runs `jarvis setup`. Never runs as root; sudo only for git on Linux. Run it again to upgrade.",
  "home.install.step_win_2": "Clones Jarvis into `%LOCALAPPDATA%\\Jarvis\\app`, or updates it.",
  "home.install.step_win_4": "Writes `jarvis.cmd` and, if you agree, adds it to your user PATH.",
  "home.install.step_win_5": "Runs `jarvis setup`. No administrator rights, no execution-policy change.",
  "home.install.read_sh": "Read the script first",
  "home.install.read_ps1": "Read the script first",
  "home.install.flags_title": "Options, after `| sh -s --`",
  "home.install.flag_yes": "take the defaults, ask nothing",
  "home.install.flag_no_onboard": "install only, skip setup",
  "home.install.flag_no_deps": "report missing tools instead of installing them",
  "home.install.flag_ref": "install a specific version",
  "home.install.flag_uninstall": "remove it; asks before deleting your config",
  "home.install.flags_windows": "On Windows the same options are environment variables, for example `$env:JARVIS_YES='1'`.",
  "home.install.after": "Later, `jarvis setup --step <name>` re-runs one step, and `jarvis setup --dry-run` shows what it would change.",
  "home.install.setup":
    "`jarvis setup` asks your name, your coding agent, which folders it may use, the skill pack, the voice engine, Tailscale serve and start at login, then shows the pairing QR code.",
  "home.install.windows_note":
    "Windows is experimental: the daemon is untested there and there is no background service or desktop app. WSL 2 with the Linux command is the safer path.",
  "home.install.manual_summary": "Install by hand instead",
  "home.install.manual_body": "The same steps without the script. You need Node.js 20+, git, Tailscale on both devices and Claude Code signed in.",
  "home.install.phone_title": "On the phone",
  "home.install.phone_body":
    "Nothing to download from a store. Join the same tailnet, scan the QR code from `jarvis setup` or `jarvis pair`, then Add to Home Screen.",

  "home.footer.license": "Open source under the MIT license.",
  "home.footer.copyright": "© 2026 Yiğit Gümüş",
  "home.footer.readme": "README",
  "home.footer.daemon": "Daemon",
  "home.footer.app": "Phone app",
  "home.footer.faq": "FAQ",
  "home.footer.changelog": "Changelog",
  "home.footer.credit": "The voice pill is adapted from Hex by Christopher Langton (MIT).",

  "notfound.meta.title": "Page not found - Jarvis",
  "notfound.headline": "Nothing here.",
  "notfound.body": "That page does not exist. The install commands and docs are on the home page.",
  "notfound.cta": "Go to the home page",
} as const;

export type CopyKey = keyof typeof copy;
export const t = (key: CopyKey): string => copy[key];

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A string as HTML, with `backticked` spans set as code. Use with set:html. */
export const rich = (key: CopyKey): string => escape(copy[key]).replace(/`([^`]+)`/g, "<code>$1</code>");

export const LINKS = {
  repo: REPO,
  daemonSecurity: `${BLOB}/apps/jarvis-daemon/README.md#security-model`,
  install: `${BLOB}/docs/INSTALL.md`,
  readme: `${REPO}#readme`,
  daemon: `${BLOB}/apps/jarvis-daemon/README.md`,
  app: `${BLOB}/apps/jarvis-app/README.md`,
  faq: `${BLOB}/docs/FAQ.md`,
  changelog: `${BLOB}/CHANGELOG.md`,
  notice: `${BLOB}/NOTICE.md`,
  hex: "https://github.com/anomalyco/hex",
} as const;

/** Every skill of the pack, grouped as in the README (test/site.test.ts checks the folders). */
export const SKILL_GROUPS: ReadonlyArray<{ name: string; skills: readonly string[] }> = [
  { name: "Router", skills: ["superskill"] },
  {
    name: "Product",
    skills: ["product-intake", "product-discovery", "writing-prds", "prioritizing-work", "writing-plans", "plan-review", "orchestrating-agents", "shipping-releases", "product-metrics", "jarvis-mode"],
  },
  {
    name: "Engineering",
    skills: ["test-driven-development", "systematic-debugging", "verification-before-completion", "code-review", "browser-qa", "git-workflow", "clean-code", "performance-optimization", "writing-skills"],
  },
  { name: "Frontend", skills: ["ui-taste", "frontend-architecture", "mobile-and-pwa"] },
  {
    name: "Design and motion",
    skills: ["design-engineering", "apple-design", "learn-taste", "pick-ui-library", "prototype", "break-ui", "fix-layout-shift", "animate", "choreograph", "gestures", "animation-vocabulary", "animation-performance", "find-animation-opportunities", "review-animations", "improve-animations", "remove-animations"],
  },
  {
    name: "Backend",
    skills: ["choosing-a-stack", "backend-architecture", "api-design", "data-modeling", "security-hardening", "threat-modeling", "scalability", "operations-sre", "building-ai-features"],
  },
  { name: "Marketing", skills: ["positioning", "copywriting", "launch-planning", "seo", "growth-experiments", "content-and-social"] },
  {
    name: "Learning",
    skills: ["tutoring", "math-reasoning", "reading-papers", "ml-research", "rapid-prototyping", "deep-research", "data-analysis", "explaining-visually", "philosophical-dialogue"],
  },
];

export const MANUAL_STEPS = `git clone ${REPO}.git
cd claude-jarvis
npm install && npm run build
npm link -w @superskill/jarvis-daemon
jarvis workspace add ~/code/my-app --name "My app"
jarvis doctor
jarvis start
# in a second terminal
tailscale serve --bg 7777
jarvis pair`;
