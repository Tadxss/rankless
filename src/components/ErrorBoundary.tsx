import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

// Catches render-time crashes anywhere below it so a bug doesn't take the whole page to a blank
// white screen — the persisted save in localStorage is untouched either way, so "reload" is a
// safe recovery path rather than a data-loss risk.
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Rankless crashed:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) {
      return this.props.children;
    }

    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-4 bg-slate-950 px-6 text-center text-slate-200">
        <p className="text-sm uppercase tracking-[0.3em] text-violet-400">System error</p>
        <h1 className="text-2xl font-semibold">Something broke the connection.</h1>
        <p className="max-w-md text-sm text-slate-400">
          The System hit an unexpected error. Your save is untouched — reloading should get you back into the run.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-lg border border-violet-700/70 bg-violet-500/10 px-5 py-2 text-sm font-medium text-violet-100 transition hover:bg-violet-500/20"
        >
          Reload
        </button>
      </div>
    );
  }
}
