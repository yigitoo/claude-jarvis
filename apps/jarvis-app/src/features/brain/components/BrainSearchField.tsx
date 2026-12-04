import { SearchField } from "../../../shared/ui/SearchField";

export function BrainSearchField({ value, onChange, busy }: { value: string; onChange: (q: string) => void; busy: boolean }) {
  return <SearchField label="Search the brain" placeholder="Search decisions, projects, people" value={value} onChange={onChange} busy={busy} />;
}
