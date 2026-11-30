const colors = {
  red: 'bg-red-600',
  amber: 'bg-amber-600',
  emerald: 'bg-emerald-600',
  slate: 'bg-slate-500',
};

export function SettingsStatusDot({ tone }: { tone: keyof typeof colors }) {
  return <span aria-hidden="true" className={`inline-block size-1.5 shrink-0 rounded-full ${colors[tone]}`} />;
}
