import { columnsIn, type Tuning } from "./scope";

/**
 * The pill's two sizes. The scope always works in Hex points; `scale` is CSS px per point.
 * - large: the in-app VoiceStage pill, Hex's plate drawn at 2x (220 x 52 px, 43 x 9 dots).
 * - compact: the desktop app's native overlay under the menu bar (136 x 32 px, a denser
 *   53 x 11 field at Hex's 2.6 pt pitch). apps/jarvis-desktop voice_pill.rs sizes its window
 *   around it.
 */
export type PillSize = "large" | "compact";

export interface PillLayout {
  readonly scale: number;
  readonly tuning: Partial<Tuning> & Pick<Tuning, "width" | "processingWidth" | "height" | "spacing" | "columns" | "rows">;
}

const SPACING = 2.6;

export const PILL_LAYOUTS: Record<PillSize, PillLayout> = {
  large: { scale: 2, tuning: { width: 110, processingWidth: 76, height: 26, spacing: SPACING, columns: columnsIn(110, SPACING), rows: 9 } },
  compact: { scale: 1, tuning: { width: 136, processingWidth: 92, height: 32, spacing: SPACING, columns: columnsIn(136, SPACING), rows: 11 } },
};

/** The largest plate a layout reaches, CSS px (what a host must leave room for). */
export const pillBox = ({ scale, tuning }: PillLayout) => ({ width: tuning.width * scale, height: tuning.height * scale });
