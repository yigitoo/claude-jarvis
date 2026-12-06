import type { Palette } from "./build";

/**
 * The named editor themes, from their published palettes: Gruvbox (morhetz/gruvbox, medium
 * contrast), VS Code's Dark+ / Light+, Atom's One Dark, Dracula, Nord (arcticicestudio),
 * Tokyo Night (night), Solarized (Ethan Schoonover), GitHub's Primer "default" themes.
 */

// ---------- Gruvbox ----------
const gbDark = {
  bg: "#282828", bg1: "#3c3836", bg2: "#504945", bg3: "#665c54", bg4: "#7c6f64",
  fg: "#ebdbb2", fg4: "#a89984", gray: "#928374",
  red: "#fb4934", green: "#b8bb26", yellow: "#fabd2f", blue: "#83a598", purple: "#d3869b", aqua: "#8ec07c", orange: "#fe8019",
};
const gbLight = {
  bg: "#fbf1c7", bg1: "#ebdbb2", bg2: "#d5c4a1", bg3: "#bdae93", bg4: "#a89984",
  fg: "#3c3836", fg4: "#7c6f64", gray: "#928374",
  red: "#9d0006", green: "#79740e", yellow: "#b57614", blue: "#076678", purple: "#8f3f71", aqua: "#427b58", orange: "#af3a03",
};

function gruvbox(c: typeof gbDark, dark: boolean): Palette {
  return {
    dark,
    chrome: {
      bg: c.bg, fg: c.fg, muted: c.fg4,
      gutterFg: c.bg4, activeGutterFg: c.yellow,
      activeLine: c.bg1, selection: c.bg2, selectionMatch: c.bg2,
      searchMatch: dark ? "#fabd2f40" : "#b5761440", searchMatchSelected: dark ? "#fabd2f80" : "#b5761480",
      cursor: c.fg, matchingBracket: c.bg3, fold: c.gray, foldPlaceholderBg: c.bg2,
      panelBg: c.bg1, border: c.bg2, accent: c.yellow,
    },
    syntax: {
      keyword: c.red, control: c.red, storage: c.orange, module: c.aqua,
      string: c.green, regexp: c.green, escape: c.orange,
      number: c.purple, constant: c.purple,
      comment: c.gray, commentItalic: true,
      variable: c.blue, definition: c.blue,
      function: c.green, functionDef: c.green, boldFunctions: true,
      type: c.yellow, className: c.yellow, namespace: c.aqua,
      property: c.blue, operator: c.fg, punctuation: c.fg4,
      tag: c.aqua, attribute: c.yellow,
      meta: c.aqua, heading: c.green, link: c.blue,
      invalid: c.red, inserted: c.green, deleted: c.red,
    },
  };
}

export const gruvboxDark = gruvbox(gbDark, true);
export const gruvboxLight = gruvbox(gbLight, false);

// ---------- VS Code Dark+ / Light+ ----------
export const vscodeDark: Palette = {
  dark: true,
  chrome: {
    bg: "#1e1e1e", fg: "#d4d4d4", muted: "#9d9d9d",
    gutterFg: "#858585", activeGutterFg: "#c6c6c6",
    activeLine: "#2a2d2e", selection: "#264f78", selectionMatch: "#add6ff26",
    searchMatch: "#623315", searchMatchSelected: "#515c6a",
    cursor: "#aeafad", matchingBracket: "#0064001a", fold: "#c5c5c5", foldPlaceholderBg: "#3a3d41",
    panelBg: "#252526", border: "#454545", accent: "#0078d4",
  },
  syntax: {
    keyword: "#569cd6", control: "#c586c0", storage: "#569cd6", module: "#c586c0",
    string: "#ce9178", regexp: "#d16969", escape: "#d7ba7d",
    number: "#b5cea8", constant: "#569cd6",
    comment: "#6a9955", commentItalic: false,
    variable: "#9cdcfe", definition: "#4fc1ff",
    function: "#dcdcaa", type: "#4ec9b0",
    property: "#9cdcfe", operator: "#d4d4d4", punctuation: "#d4d4d4",
    tag: "#569cd6", attribute: "#9cdcfe",
    meta: "#569cd6", heading: "#569cd6", link: "#ce9178",
    invalid: "#f44747", inserted: "#b5cea8", deleted: "#ce9178",
  },
};

export const vscodeLight: Palette = {
  dark: false,
  chrome: {
    bg: "#ffffff", fg: "#000000", muted: "#616161",
    gutterFg: "#237893", activeGutterFg: "#0b216f",
    activeLine: "#f3f3f3", selection: "#add6ff", selectionMatch: "#add6ff80",
    searchMatch: "#ea5c0055", searchMatchSelected: "#a8ac94",
    cursor: "#000000", matchingBracket: "#0064001a", fold: "#424242", foldPlaceholderBg: "#e8e8e8",
    panelBg: "#f3f3f3", border: "#c8c8c8", accent: "#005fb8",
  },
  syntax: {
    keyword: "#0000ff", control: "#af00db", storage: "#0000ff", module: "#af00db",
    string: "#a31515", regexp: "#811f3f", escape: "#ee0000",
    number: "#098658", constant: "#0000ff",
    comment: "#008000", commentItalic: false,
    variable: "#001080", definition: "#0070c1",
    function: "#795e26", type: "#267f99",
    property: "#001080", operator: "#000000", punctuation: "#000000",
    tag: "#800000", attribute: "#e50000",
    meta: "#0000ff", heading: "#800000", link: "#a31515",
    invalid: "#cd3131", inserted: "#098658", deleted: "#a31515",
  },
};

// ---------- One Dark ----------
export const oneDark: Palette = {
  dark: true,
  chrome: {
    bg: "#282c34", fg: "#abb2bf", muted: "#7f848e",
    gutterBg: "#282c34", gutterFg: "#495162", activeGutterFg: "#abb2bf",
    activeLine: "#2c313c", selection: "#3e4451", selectionMatch: "#3e445180",
    searchMatch: "#42557b", searchMatchSelected: "#314365",
    cursor: "#528bff", matchingBracket: "#515a6b", fold: "#7f848e", foldPlaceholderBg: "#3e4451",
    panelBg: "#21252b", border: "#181a1f", accent: "#528bff",
  },
  syntax: {
    keyword: "#c678dd", string: "#98c379", regexp: "#56b6c2", escape: "#56b6c2",
    number: "#d19a66", constant: "#d19a66",
    comment: "#5c6370", commentItalic: true,
    variable: "#e06c75", definition: "#e5c07b",
    function: "#61afef", type: "#e5c07b",
    property: "#e06c75", operator: "#56b6c2", punctuation: "#abb2bf",
    tag: "#e06c75", attribute: "#d19a66",
    meta: "#abb2bf", heading: "#e06c75", link: "#61afef",
    invalid: "#ffffff", inserted: "#98c379", deleted: "#e06c75",
  },
};

// ---------- Dracula ----------
const dr = { bg: "#282a36", line: "#44475a", fg: "#f8f8f2", comment: "#6272a4", cyan: "#8be9fd", green: "#50fa7b", orange: "#ffb86c", pink: "#ff79c6", purple: "#bd93f9", red: "#ff5555", yellow: "#f1fa8c" };
export const dracula: Palette = {
  dark: true,
  chrome: {
    bg: dr.bg, fg: dr.fg, muted: dr.comment,
    gutterFg: dr.comment, activeGutterFg: dr.fg,
    activeLine: "#44475a75", selection: dr.line, selectionMatch: "#424450",
    searchMatch: "#ffffff40", searchMatchSelected: "#ffb86c70",
    cursor: dr.fg, matchingBracket: "#44475a", fold: dr.comment, foldPlaceholderBg: dr.line,
    panelBg: "#21222c", border: "#191a21", accent: dr.purple,
  },
  syntax: {
    keyword: dr.pink, string: dr.yellow, regexp: dr.red, escape: dr.pink,
    number: dr.purple, constant: dr.purple,
    comment: dr.comment, commentItalic: false,
    variable: dr.fg, definition: dr.fg,
    function: dr.green, type: dr.cyan, italicTypes: true,
    property: dr.fg, operator: dr.pink, punctuation: dr.fg,
    tag: dr.pink, attribute: dr.green,
    meta: dr.pink, heading: dr.purple, link: dr.cyan,
    invalid: dr.red, inserted: dr.green, deleted: dr.red,
  },
};

// ---------- Nord ----------
const nd = {
  n0: "#2e3440", n1: "#3b4252", n2: "#434c5e", n3: "#4c566a", n4: "#d8dee9", n5: "#e5e9f0", n6: "#eceff4",
  n7: "#8fbcbb", n8: "#88c0d0", n9: "#81a1c1", n10: "#5e81ac", red: "#bf616a", orange: "#d08770", yellow: "#ebcb8b", green: "#a3be8c", purple: "#b48ead",
};
export const nord: Palette = {
  dark: true,
  chrome: {
    bg: nd.n0, fg: nd.n4, muted: "#7b88a1",
    gutterFg: nd.n3, activeGutterFg: nd.n4,
    activeLine: nd.n1, selection: "#434c5ecc", selectionMatch: "#434c5e88",
    searchMatch: "#88c0d066", searchMatchSelected: "#88c0d0aa",
    cursor: nd.n4, matchingBracket: nd.n2, fold: "#616e88", foldPlaceholderBg: nd.n2,
    panelBg: "#3b4252", border: "#3b4252", accent: nd.n8,
  },
  syntax: {
    keyword: nd.n9, string: nd.green, regexp: nd.yellow, escape: nd.yellow,
    number: nd.purple, constant: nd.n9,
    comment: "#616e88", commentItalic: false,
    variable: nd.n4, definition: nd.n4,
    function: nd.n8, type: nd.n7,
    property: nd.n4, operator: nd.n9, punctuation: "#eceff4",
    tag: nd.n9, attribute: nd.n7,
    meta: nd.n10, heading: nd.n8, link: nd.n8,
    invalid: nd.red, inserted: nd.green, deleted: nd.red,
  },
};

// ---------- Tokyo Night ----------
export const tokyoNight: Palette = {
  dark: true,
  chrome: {
    bg: "#1a1b26", fg: "#a9b1d6", muted: "#787c99",
    gutterFg: "#363b54", activeGutterFg: "#737aa2",
    activeLine: "#1e202e", selection: "#515c7e4d", selectionMatch: "#515c7e33",
    searchMatch: "#3d59a166", searchMatchSelected: "#3d59a1aa",
    cursor: "#c0caf5", matchingBracket: "#3b4261", fold: "#545c7e", foldPlaceholderBg: "#292e42",
    panelBg: "#16161e", border: "#101014", accent: "#7aa2f7",
  },
  syntax: {
    keyword: "#9d7cd8", control: "#bb9af7", storage: "#9d7cd8", module: "#7dcfff",
    string: "#9ece6a", regexp: "#b4f9f8", escape: "#89ddff",
    number: "#ff9e64", constant: "#ff9e64",
    comment: "#565f89", commentItalic: true,
    variable: "#c0caf5", definition: "#c0caf5",
    function: "#7aa2f7", type: "#2ac3de", className: "#2ac3de",
    property: "#73daca", operator: "#89ddff", punctuation: "#89ddff",
    tag: "#f7768e", attribute: "#bb9af7",
    meta: "#89ddff", heading: "#89ddff", link: "#73daca",
    invalid: "#ff5370", inserted: "#449dab", deleted: "#914c54",
  },
};

// ---------- Solarized ----------
const sol = {
  base03: "#002b36", base02: "#073642", base01: "#586e75", base00: "#657b83", base0: "#839496", base1: "#93a1a1", base2: "#eee8d5", base3: "#fdf6e3",
  yellow: "#b58900", orange: "#cb4b16", red: "#dc322f", magenta: "#d33682", violet: "#6c71c4", blue: "#268bd2", cyan: "#2aa198", green: "#859900",
};
const solSyntax = (dark: boolean): Palette["syntax"] => ({
  keyword: sol.green, storage: sol.green, module: sol.orange,
  string: sol.cyan, regexp: sol.red, escape: sol.red,
  number: sol.magenta, constant: sol.yellow,
  comment: dark ? sol.base01 : sol.base1, commentItalic: true,
  variable: sol.blue, definition: sol.blue,
  function: sol.blue, type: sol.yellow, className: sol.yellow, namespace: sol.violet,
  property: dark ? sol.base0 : sol.base00, operator: sol.green, punctuation: dark ? sol.base0 : sol.base00,
  tag: sol.blue, attribute: dark ? sol.base1 : sol.base01,
  meta: sol.orange, heading: sol.yellow, link: sol.violet,
  invalid: sol.red, inserted: sol.green, deleted: sol.red,
});
export const solarizedDark: Palette = {
  dark: true,
  chrome: {
    bg: sol.base03, fg: sol.base0, muted: sol.base01,
    gutterFg: sol.base01, activeGutterFg: sol.base1,
    activeLine: sol.base02, selection: "#274642", selectionMatch: "#2746428a",
    searchMatch: "#b5890055", searchMatchSelected: "#b58900aa",
    cursor: sol.base1, matchingBracket: "#073642", fold: sol.base01, foldPlaceholderBg: sol.base02,
    panelBg: "#00212b", border: sol.base02, accent: sol.blue,
  },
  syntax: solSyntax(true),
};
export const solarizedLight: Palette = {
  dark: false,
  chrome: {
    bg: sol.base3, fg: sol.base00, muted: sol.base1,
    gutterFg: sol.base1, activeGutterFg: sol.base01,
    activeLine: sol.base2, selection: "#e0dac6", selectionMatch: "#e0dac680",
    searchMatch: "#b5890040", searchMatchSelected: "#b5890080",
    cursor: sol.base01, matchingBracket: sol.base2, fold: sol.base1, foldPlaceholderBg: sol.base2,
    panelBg: sol.base2, border: "#ddd6c1", accent: sol.blue,
  },
  syntax: solSyntax(false),
};

// ---------- GitHub (Primer default) ----------
export const githubDark: Palette = {
  dark: true,
  chrome: {
    bg: "#0d1117", fg: "#e6edf3", muted: "#8b949e",
    gutterFg: "#6e7681", activeGutterFg: "#e6edf3",
    activeLine: "#6e76811a", selection: "#264f78", selectionMatch: "#3fb95040",
    searchMatch: "#f2cc6080", searchMatchSelected: "#9e6a03",
    cursor: "#2f81f7", matchingBracket: "#3fb95040", fold: "#6e7681", foldPlaceholderBg: "#21262d",
    panelBg: "#161b22", border: "#30363d", accent: "#2f81f7",
  },
  syntax: {
    keyword: "#ff7b72", string: "#a5d6ff", regexp: "#7ee787", escape: "#7ee787",
    number: "#79c0ff", constant: "#79c0ff",
    comment: "#8b949e", commentItalic: false,
    variable: "#e6edf3", definition: "#ffa657",
    function: "#d2a8ff", type: "#ffa657",
    property: "#79c0ff", operator: "#ff7b72", punctuation: "#e6edf3",
    tag: "#7ee787", attribute: "#79c0ff",
    meta: "#79c0ff", heading: "#1f6feb", link: "#a5d6ff",
    invalid: "#ffa198", inserted: "#aff5b4", deleted: "#ffdcd7",
  },
};
export const githubLight: Palette = {
  dark: false,
  chrome: {
    bg: "#ffffff", fg: "#1f2328", muted: "#656d76",
    gutterFg: "#8c959f", activeGutterFg: "#1f2328",
    activeLine: "#eaeef280", selection: "#0969da33", selectionMatch: "#4ac26b40",
    searchMatch: "#fae17d80", searchMatchSelected: "#bf8700",
    cursor: "#0969da", matchingBracket: "#4ac26b40", fold: "#8c959f", foldPlaceholderBg: "#eaeef2",
    panelBg: "#f6f8fa", border: "#d0d7de", accent: "#0969da",
  },
  syntax: {
    keyword: "#cf222e", string: "#0a3069", regexp: "#116329", escape: "#116329",
    number: "#0550ae", constant: "#0550ae",
    comment: "#6e7781", commentItalic: false,
    variable: "#1f2328", definition: "#953800",
    function: "#8250df", type: "#953800",
    property: "#0550ae", operator: "#cf222e", punctuation: "#1f2328",
    tag: "#116329", attribute: "#0550ae",
    meta: "#0550ae", heading: "#0550ae", link: "#0a3069",
    invalid: "#82071e", inserted: "#116329", deleted: "#82071e",
  },
};

// ---------- Per-language roles ----------
// The tokens VS Code colours on its own in HTML, CSS, TS/JS, Python, Go, Ruby and Rust: this/self,
// builtins, decorators, macros, lifetimes, attributes, CSS selectors/values/units/colours, HTML
// attribute values, template interpolation, Ruby @ivars, :symbols and Constants.
type Extra = Partial<Palette["syntax"]>;
const extras: [Palette, Extra][] = [
  [gruvboxDark, { self: gbDark.purple, builtin: gbDark.orange, decorator: gbDark.aqua, macro: gbDark.aqua, lifetime: gbDark.orange, annotation: gbDark.aqua, selector: gbDark.yellow, value: gbDark.aqua, unit: gbDark.purple, color: gbDark.purple, attributeValue: gbDark.green, interpolation: gbDark.orange, instanceVar: gbDark.orange, symbol: gbDark.purple, constantName: gbDark.yellow, namespace: gbDark.aqua }],
  [gruvboxLight, { self: gbLight.purple, builtin: gbLight.orange, decorator: gbLight.aqua, macro: gbLight.aqua, lifetime: gbLight.orange, annotation: gbLight.aqua, selector: gbLight.yellow, value: gbLight.aqua, unit: gbLight.purple, color: gbLight.purple, attributeValue: gbLight.green, interpolation: gbLight.orange, instanceVar: gbLight.orange, symbol: gbLight.purple, constantName: gbLight.yellow, namespace: gbLight.aqua }],
  [vscodeDark, { self: "#569cd6", builtin: "#dcdcaa", decorator: "#dcdcaa", macro: "#569cd6", lifetime: "#569cd6", annotation: "#dcdcaa", tagBracket: "#808080", selector: "#d7ba7d", value: "#ce9178", unit: "#b5cea8", color: "#ce9178", attributeValue: "#ce9178", interpolation: "#569cd6", instanceVar: "#9cdcfe", symbol: "#569cd6", constantName: "#4fc1ff", namespace: "#4ec9b0" }],
  [vscodeLight, { self: "#0000ff", builtin: "#795e26", decorator: "#795e26", macro: "#0000ff", lifetime: "#0000ff", annotation: "#795e26", tagBracket: "#800000", selector: "#800000", value: "#0451a5", unit: "#098658", color: "#0451a5", attributeValue: "#0000ff", interpolation: "#0000ff", instanceVar: "#001080", symbol: "#0000ff", constantName: "#0070c1", namespace: "#267f99" }],
  [oneDark, { tagBracket: "#abb2bf", self: "#e5c07b", builtin: "#56b6c2", decorator: "#61afef", macro: "#56b6c2", lifetime: "#c678dd", annotation: "#e5c07b", selector: "#d19a66", value: "#56b6c2", unit: "#e06c75", color: "#d19a66", attributeValue: "#98c379", interpolation: "#c678dd", instanceVar: "#e06c75", symbol: "#56b6c2", constantName: "#d19a66", namespace: "#e5c07b" }],
  [dracula, { self: dr.purple, builtin: dr.cyan, decorator: dr.green, macro: dr.green, lifetime: dr.pink, annotation: dr.green, selector: dr.green, value: dr.cyan, unit: dr.pink, color: dr.purple, attributeValue: dr.yellow, interpolation: dr.pink, instanceVar: dr.purple, symbol: dr.purple, constantName: dr.cyan, namespace: dr.cyan }],
  [nord, { self: nd.n9, builtin: nd.n8, decorator: nd.orange, macro: nd.n8, lifetime: nd.n9, annotation: nd.orange, selector: nd.n7, value: nd.n9, unit: nd.purple, color: nd.purple, attributeValue: nd.green, interpolation: nd.n9, instanceVar: nd.yellow, symbol: nd.purple, constantName: nd.n7, namespace: nd.n7 }],
  [tokyoNight, { self: "#f7768e", builtin: "#2ac3de", decorator: "#e0af68", macro: "#7dcfff", lifetime: "#bb9af7", annotation: "#e0af68", selector: "#9ece6a", value: "#ff9e64", unit: "#f7768e", color: "#ff9e64", attributeValue: "#9ece6a", interpolation: "#7dcfff", instanceVar: "#f7768e", symbol: "#ff9e64", constantName: "#e0af68", namespace: "#2ac3de" }],
  [solarizedDark, { self: sol.violet, builtin: sol.orange, decorator: sol.orange, macro: sol.orange, lifetime: sol.green, annotation: sol.orange, selector: sol.yellow, value: sol.cyan, unit: sol.magenta, color: sol.magenta, attributeValue: sol.cyan, interpolation: sol.red, instanceVar: sol.violet, symbol: sol.magenta, constantName: sol.yellow }],
  [solarizedLight, { self: sol.violet, builtin: sol.orange, decorator: sol.orange, macro: sol.orange, lifetime: sol.green, annotation: sol.orange, selector: sol.yellow, value: sol.cyan, unit: sol.magenta, color: sol.magenta, attributeValue: sol.cyan, interpolation: sol.red, instanceVar: sol.violet, symbol: sol.magenta, constantName: sol.yellow }],
  [githubDark, { tagBracket: "#e6edf3", self: "#79c0ff", builtin: "#79c0ff", decorator: "#d2a8ff", macro: "#d2a8ff", lifetime: "#ff7b72", annotation: "#79c0ff", selector: "#7ee787", value: "#79c0ff", unit: "#ff7b72", color: "#79c0ff", attributeValue: "#a5d6ff", interpolation: "#ff7b72", instanceVar: "#ffa657", symbol: "#79c0ff", constantName: "#79c0ff", namespace: "#ffa657" }],
  [githubLight, { self: "#0550ae", builtin: "#0550ae", decorator: "#8250df", macro: "#8250df", lifetime: "#cf222e", annotation: "#0550ae", selector: "#116329", value: "#0550ae", unit: "#cf222e", color: "#0550ae", attributeValue: "#0a3069", interpolation: "#cf222e", instanceVar: "#953800", symbol: "#0550ae", constantName: "#0550ae", namespace: "#953800" }],
];
for (const [pal, extra] of extras) Object.assign(pal.syntax, extra);
