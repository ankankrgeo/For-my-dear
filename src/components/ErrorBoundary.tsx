import { Component, type ErrorInfo, type ReactNode } from 'react';

type BoundaryScope = 'app' | 'memories' | 'lightbox';

interface ErrorBoundaryProps {
  children: ReactNode;
  scope?: BoundaryScope;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

const COPY: Record<BoundaryScope, { title: string; detail: string }> = {
  app: {
    title: 'A page slipped out of the album.',
    detail: 'The keepsake is still here. Reload to bring it back to the cover.',
  },
  memories: {
    title: 'The collage lost its footing for a moment.',
    detail: 'Reload the keepsake to bring the memories back into frame.',
  },
  lightbox: {
    title: 'This print slipped out of frame.',
    detail: 'Reload the keepsake to reopen the memory safely.',
  },
};

/**
 * Calm last line of defense around the app, the memories collage, and the
 * lightbox. Instead of white-screening, it offers one quiet recovery action.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    try {
      console.error('[Keepsake] Recoverable render error', error, info.componentStack);
    } catch {
      // Logging must never mask the recovery UI.
    }
  }

  private handleReload = (): void => {
    this.setState({ hasError: false });
    try {
      window.location.reload();
    } catch {
      try {
        window.location.href = window.location.href;
      } catch {
        // The state reset above still remounts the tree if navigation is blocked.
      }
    }
  };

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;

    const scope = this.props.scope ?? 'app';
    const copy = COPY[scope];

    return (
      <div className={`error-boundary error-boundary--${scope}`} role="alert">
        <div className="error-boundary__card">
          <span className="error-boundary__rule" aria-hidden="true" />
          <p className="error-boundary__eyebrow">Midnight Paper</p>
          <h2 className="error-boundary__title">{copy.title}</h2>
          <p className="error-boundary__detail">{copy.detail}</p>
          <button type="button" className="btn btn--wax error-boundary__action" onClick={this.handleReload}>
            Reload keepsake
          </button>
        </div>
      </div>
    );
  }
}
