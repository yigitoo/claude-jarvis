const MORNING = 5;
const AFTERNOON = 12;
const EVENING = 18;

/** "Good morning" from 05:00, "Good afternoon" from 12:00, "Good evening" from 18:00 until 05:00. */
export function greetingFor(date: Date): string {
  const h = date.getHours();
  if (h >= MORNING && h < AFTERNOON) return "Good morning";
  if (h >= AFTERNOON && h < EVENING) return "Good afternoon";
  return "Good evening";
}
