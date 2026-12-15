import type { WriterName } from '../types/story';

interface WriterBadgeProps {
  writer: WriterName | null;
}

const WRITER_STYLES: Record<WriterName, { container: string; indicator: string }> = {
  'Senior Writer': {
    container:
      'bg-surface-container text-on-secondary-fixed-variant border-secondary-fixed',
    indicator: 'bg-secondary-container',
  },
  Mayvin: {
    container:
      'bg-tertiary-fixed text-on-tertiary-fixed-variant border-tertiary-fixed-dim',
    indicator: 'bg-on-tertiary-container',
  },
  Wanxiang: {
    container:
      'bg-primary-fixed text-on-primary-fixed-variant border-primary-fixed-dim',
    indicator: 'bg-surface-tint',
  },
};

export function WriterBadge({ writer }: WriterBadgeProps) {
  if (!writer) return null;

  const style = WRITER_STYLES[writer];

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
