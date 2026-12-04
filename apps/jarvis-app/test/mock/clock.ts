/** Fixed "now" for deterministic screenshots, or real time. */
export const NOW = process.env.MOCK_NOW ? Date.parse(process.env.MOCK_NOW) : Date.now();
const startedAt = Date.now();
export const now = () => NOW + (Date.now() - startedAt);
export const iso = (msAgo = 0) => new Date(now() - msAgo).toISOString();
export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;
