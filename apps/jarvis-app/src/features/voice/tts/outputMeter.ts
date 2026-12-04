/**
 * The loudness of what Jarvis is saying right now, for the voice pill's scope. Web Audio
 * playback installs a real meter (an AnalyserNode); speechSynthesis can't be measured, so
 * there is none and the pill draws synthetic levels instead.
 */
type Meter = () => number;

let meter: Meter | null = null;

export function setOutputMeter(next: Meter | null): void {
  meter = next;
}

/** The output's loudness in dBFS, or null when it can't be measured (the pill synthesizes). */
export function readOutputDb(): number | null {
  return meter ? meter() : null;
}
