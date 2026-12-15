interface LangTagProps {
  label: string;
}

export function LangTag({ label }: LangTagProps) {
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-surface-container-low text-on-surface-variant border border-outline-variant text-[12px] leading-[16px] font-medium whitespace-nowrap shrink-0">
      {label}
    </span>
  );
}
