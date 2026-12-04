# React Bits

`DavidHDev/react-bits` - 215+ animated, interactive, highly customizable components: the **expressive** end of the spectrum. Each component ships in four variants: JS or TS x CSS or Tailwind.

**License: MIT + Commons Clause.** Use freely in personal and commercial products; do **not** sell, sublicense or redistribute the components themselves (alone, bundled, or ported). See `../licensing.md`.

## Categories
| Category | Examples |
|---|---|
| Text animations (33) | `SplitText`, `BlurText`, `ShinyText`, `GradientText`, `DecryptedText`, `ScrambledText`, `RotatingText`, `TextType`, `ScrollReveal`, `ScrollFloat`, `ScrollVelocity`, `CountUp`, `TrueFocus`, `VariableProximity`, `TextPressure`, `CircularText`, `FuzzyText`, `GlitchText`, `ASCIIText` |
| Animations (39) | `AnimatedContent`, `FadeContent`, `Magnet`, `ClickSpark`, `StarBorder`, `ElectricBorder`, `GlareHover`, `LogoLoop`, `PixelTransition`, `ImageTrail`, cursors (`BlobCursor`, `SplashCursor`, `TargetCursor`, `GhostCursor`), `MetaBalls`, `Noise` |
| Components (48) | `MagicBento`, `SpotlightCard`, `TiltedCard`, `ProfileCard`, `CardSwap`, `Stack`, `CircularGallery`, `DomeGallery`, `Masonry`, `Dock`, `GooeyNav`, `PillNav`, `CardNav`, `StaggeredMenu`, `FlowingMenu`, `Carousel`, `Stepper`, `Counter`, `ElasticSlider`, `FluidGlass`, `GlassSurface`, `Lanyard`, `ModelViewer` |
| Backgrounds (68) | `Aurora`, `Silk`, `Galaxy`, `Iridescence`, `LiquidEther`, `LiquidChrome`, `Threads`, `Beams`, `Hyperspeed`, `Particles`, `DotGrid`, `GridDistortion`, `LightRays`, `Plasma`, `Prism`, `Waves`, `Orb`, `DarkVeil`, `SoftAurora`, `Grainient` |
| Micro (35) | `HoldButton`, `SwipeRow`, `SquishSwitch`, `SpringCheck`, `GlideSelect`, `PromptBar`, `VoicePill`, `PeekRating`, `SwipeToast`, `PulseHeart` |

## Install
```bash
# <Name>-<JS|TS>-<CSS|TW>
npx shadcn@latest add @react-bits/SplitText-TS-TW
npx shadcn@latest add @react-bits/Aurora-TS-TW
```
Also available via jsrepo and copy-paste from reactbits.dev. Check dependencies first: many use `gsap`, `motion`, `ogl`, `three`, `@react-three/fiber` or `matter-js`.

## When to use
- Expressive/marketing register, portfolios, launch pages, event sites.
- **One** statement background or gallery per page, ideally in the hero or a single showcase section.
- Micro components for playful brands (consumer apps), sparingly.

## When to avoid
- Dashboards, settings, forms, docs - tool and editorial registers.
- Anything above-the-fold that must be fast on low-end mobile, unless lazy-loaded with a static fallback.
- Cursor replacements on content-heavy pages (they hurt usability).

## Taste & performance rules
- Tune the props on reactbits.dev's live controls first, then copy values; default colors rarely match a brand - pass theme colors.
- WebGL backgrounds: `dynamic(() => import(...), { ssr: false })`, lower `dpr` on mobile, pause when off-screen, provide a CSS gradient fallback for reduced motion.
- Text effects split text into spans: keep an accessible label (`aria-label` on the wrapper, `aria-hidden` on pieces) - verify the component does, add it if not.
- Remove what you don't use: TS-TW variant + Tailwind keeps styling consistent with the rest of the app.

Docs: https://reactbits.dev - MCP: https://reactbits.dev/get-started/mcp
