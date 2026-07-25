import React from 'react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ errorInfo });
    this.props.onError?.(error, errorInfo);

    if (process.env.NODE_ENV !== 'production') {
      console.error('ErrorBoundary caught an error:', error, errorInfo);
    }
  }

  handleTryAgain = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    this.props.onReset?.();
  };

  handleRefresh = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    const errorMessage = this.state.error?.toString() || 'Unknown error';
    const componentStack = this.state.errorInfo?.componentStack || '';

    return (
      <main className="error-boundary" role="alert" aria-labelledby="app-error-title">
        <div className="error-boundary-content">
          <span className="error-boundary-icon" aria-hidden="true">!</span>
          <h1 id="app-error-title">Something went wrong</h1>
          <p>The page could not finish loading. Try again, or reload the website.</p>

          <div className="error-boundary-actions">
            <button onClick={this.handleTryAgain} className="error-boundary-button" type="button">
              Try Again
            </button>
            <button onClick={this.handleRefresh} className="error-boundary-button secondary" type="button">
              Reload Page
            </button>
          </div>

          {process.env.NODE_ENV === 'development' && (
            <details className="error-details">
              <summary>Error details</summary>
              <pre>{errorMessage}</pre>
              {componentStack && <pre>{componentStack}</pre>}
            </details>
          )}
        </div>
      </main>
    );
  }
}

export default ErrorBoundary;
