import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

function formatErrorSummary(raw: string): string {
  try {
    const parsed = JSON.parse(raw) as {
      error?: string;
      operationType?: string;
      path?: string;
    };
    if (parsed && typeof parsed.error === 'string') {
      if (parsed.error.toLowerCase().includes('quota exceeded')) {
        return 'Daily Firestore quota has been reached. Quota resets daily at midnight Pacific time.';
      }
      if (parsed.error.toLowerCase().includes('permission')) {
        return `Cloud sync permission error (${parsed.operationType ?? 'read/write'} on ${parsed.path ?? 'database'}). Please sign in again or reload.`;
      }
      return parsed.error;
    }
  } catch {
    // Plain error message
  }
  return raw || 'An unexpected application error occurred.';
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message,
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, errorInfo);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-background text-on-background flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-surface-container-lowest border border-outline-variant rounded-xl p-6 space-y-4 shadow-sm">
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="w-5 h-5 text-error shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <h1 className="font-display text-[18px] leading-[24px] font-semibold text-on-surface">
                Something went wrong
              </h1>
              <p className="text-[13px] leading-[20px] text-on-surface-variant">
                {formatErrorSummary(this.state.errorMessage)}
              </p>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary-container text-on-primary text-[13px] leading-[20px] font-medium hover:opacity-90 transition-opacity cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Reload App</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
