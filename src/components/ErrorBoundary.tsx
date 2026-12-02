import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected error occurred.',
    };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#F8FAF9] text-[#111C17] flex items-center justify-center p-6"
        >
          <div className="max-w-lg w-full bg-white border border-[#DCE5E0] rounded-2xl p-8 space-y-5">
            <div className="flex items-center gap-3 text-[#B91C1C]">
              <AlertTriangle className="w-7 h-7 shrink-0" aria-hidden="true" />
              <h1 className="text-2xl font-bold">کچھ خرابی پیش آ گئی ہے</h1>
            </div>
            <p className="text-lg text-[#33413B] leading-relaxed">
              صفحہ لوڈ کرتے وقت عارضی مسئلہ آیا۔ براہ کرم صفحہ دوبارہ لوڈ کریں۔
            </p>
            <p className="text-sm text-[#64748B]" dir="ltr">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 min-h-[48px] px-6 py-3 bg-[#0F6248] text-white font-semibold rounded-xl hover:bg-[#0B4D38] transition-colors"
            >
              <RotateCcw className="w-5 h-5" aria-hidden="true" />
              <span>صفحہ دوبارہ لوڈ کریں / Reload</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
