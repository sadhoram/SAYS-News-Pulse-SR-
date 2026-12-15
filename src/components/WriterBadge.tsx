interface WriterBadgeProps {
  writer: string | null;
}

const BADGE_PALETTES = [
  {
    container:
      'bg-surface-container text-on-secondary-fixed-variant border-secondary-fixed',
    indicator: 'bg-secondary-container',
  },
  {
    container:
      'bg-tertiary-fixed text-on-tertiary-fixed-variant border-tertiary-fixed-dim',
    indicator: 'bg-on-tertiary-container',
  },
  {
    container:
      'bg-primary-fixed text-on-primary-fixed-variant border-primary-fixed-dim',
    indicator: 'bg-surface-tint',
  },
];

function getPaletteForWriter(writer: string) {
  let hash = 0;
  for (let i = 0; i < writer.length; i++) {
    hash = (hash * 31 + writer.charCodeAt(i)) >>> 0;
  }
  return BADGE_PALETTES[hash % BADGE_PALETTES.length];
}

export function WriterBadge({ writer }: WriterBadgeProps) {
  if (!writer) return null;

  const style = getPaletteForWriter(writer);

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[12px] leading-[16px] font-medium whitespace-nowrap shrink-0 ${style.container}`}
    >
      <span
        aria-hidden="true"
        className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.indicator}`}
      />
      <span>{writer}</span>
    </span>
  );
}
