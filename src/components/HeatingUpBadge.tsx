import { useId, useState } from 'react';
import { Flame } from 'lucide-react';

interface HeatingUpBadgeProps {
  reason?: string;
  align?: 'left' | 'right';
}

export function HeatingUpBadge({ reason, align = 'left' }: HeatingUpBadgeProps) {
  const [pinnedOpen, setPinnedOpen] = useState(false);
  const tooltipId = useId();
  const displayReason =
    reason?.trim() || 'Rapid multi-outlet or social acceleration in the last 24 hrs.';

  const positionClass = align === 'right' ? 'right-0' : 'left-0';

  return (
    <span
      className="relative inline-flex items-center group/heat"
      onMouseLeave={() => setPinnedOpen(false)}
    >
      <button
        type="button"
        aria-describedby={tooltipId}
        aria-label={`Heating Up: ${displayReason}`}
        onClick={(e) => {
          e.stopPropagation();
          setPinnedOpen((prev) => !prev);
        }}
        onBlur={() => setPinnedOpen(false)}
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200/90 text-[11px] leading-[16px] font-medium whitespace-nowrap shrink-0 cursor-help transition-colors duration-150 hover:bg-amber-100/80 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-amber-600"
      >
        <Flame className="w-3 h-3 text-amber-600 shrink-0" aria-hidden="true" />
        <span>Heating Up</span>
      </button>

      <span
        id={tooltipId}
        role="tooltip"
        className={`absolute ${positionClass} top-full mt-1.5 w-64 max-w-[calc(100vw-3rem)] rounded-lg bg-on-surface text-surface-container-lowest px-3 py-2 shadow-lg z-30 text-left pointer-events-none transition-all duration-150 ${
          pinnedOpen
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-0.5 group-hover/heat:opacity-100 group-hover/heat:translate-y-0 group-focus-within/heat:opacity-100 group-focus-within/heat:translate-y-0'
        }`}
      >
        <span className="block text-[11px] leading-[14px] font-semibold text-amber-300 mb-0.5">
          Why it’s trending
        </span>
        <span className="block text-[12px] leading-[17px] font-normal text-surface-container-lowest tabular-nums">
          {displayReason}
        </span>
      </span>
    </span>
  );
}
