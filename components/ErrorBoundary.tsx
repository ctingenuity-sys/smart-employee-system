import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return this.props.fallback || (
        <div className="min-h-screen flex items-center justify-center bg-slate-950 p-4 text-slate-100" dir="rtl">
          <div className="bg-slate-900 border border-slate-800 p-8 rounded-2xl shadow-2xl max-w-md w-full text-center">
            <div className="w-16 h-16 bg-red-500/10 border border-red-500/30 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <i className="fas fa-exclamation-triangle text-red-400 text-2xl"></i>
            </div>
            <h2 className="text-xl font-bold text-white mb-2">عذراً، حدث خطأ ما</h2>
            <p className="text-slate-400 mb-6 text-sm">
              واجه التطبيق مشكلة غير متوقعة. يرجى إعادة تحميل الصفحة.
            </p>
            <button
              onClick={() => {
                try {
                  if ('caches' in window) {
                    caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k)))).then(() => window.location.reload());
                    return;
                  }
                } catch (e) {}
                window.location.reload();
              }}
              className="bg-blue-600 text-white font-bold px-6 py-3 rounded-xl hover:bg-blue-500 transition-colors w-full shadow-lg shadow-blue-600/30"
            >
              إعادة تحميل الصفحة ومسح الذاكرة
            </button>
            {(Boolean((import.meta as any)?.env?.DEV) || (typeof process !== 'undefined' && process.env?.NODE_ENV === 'development')) && this.state.error && (
              <div className="mt-4 text-left bg-slate-950 border border-slate-800 text-red-300 p-4 rounded-xl text-xs overflow-auto max-h-40 font-mono" dir="ltr">
                {this.state.error.toString()}
              </div>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
