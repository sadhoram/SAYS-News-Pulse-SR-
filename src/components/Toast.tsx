import { CheckCircle2 } from 'lucide-react';

interface ToastProps {
  message: string;
  visible: boolean;
}

export function Toast({ message, visible }: ToastProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-50 pointer-events-none transition-all duration-200 ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
      }`}
    >
      <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-primary-container text-on-primary text-[14px] leading-[20px] font-medium shadow-lg whitespace-nowrap">
        <CheckCircle2 className="w-4 h-4 text-secondary-fixed-dim shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </div>
    </div>
  );
}
