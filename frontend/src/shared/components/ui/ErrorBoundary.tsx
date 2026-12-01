import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Catches render-time errors in its subtree — notably a rejected `lazy()` chunk
 * import — so React does not unmount the whole application (issue #46).
 * `Suspense` only covers the loading state; without a boundary above the
 * routes, a failed dynamic import propagates to the root and blanks the page.
 */
class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    // Surface the failure (e.g. a chunk load error) without crashing the app.
    console.error('Unhandled UI error:', error, errorInfo);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }
    if (this.props.fallback) {
      return this.props.fallback;
    }
    return (
      <div
        role="alert"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '1rem',
          minHeight: '100vh',
          padding: '2rem',
          textAlign: 'center',
        }}
      >
        <h1 style={{ fontSize: '1.25rem', fontWeight: 600, color: '#1f2937' }}>
          Something went wrong
        </h1>
        <p style={{ color: '#4b5563' }}>
          This page could not be loaded. Please reload to try again.
        </p>
        <button
          type="button"
          onClick={this.handleReload}
          style={{
            padding: '0.5rem 1rem',
            borderRadius: '0.375rem',
            background: '#2563eb',
            color: '#fff',
            border: 'none',
            cursor: 'pointer',
          }}
        >
          Reload
        </button>
      </div>
    );
  }
}

export default ErrorBoundary;
