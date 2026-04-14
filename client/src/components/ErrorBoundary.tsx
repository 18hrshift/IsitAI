import React, { Component } from 'react';
import type { ReactNode, ErrorInfo } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '100vh',
          gap: '1.5rem',
          fontFamily: 'var(--font-mono)',
          color: 'var(--color-text-primary)',
        }}>
          <h1 style={{ fontSize: 'var(--text-3xl)', color: 'var(--color-danger)' }}>
            SYSTEM ERROR
          </h1>
          <p style={{ color: 'var(--color-text-secondary)' }}>
            Something went wrong. The feed has been compromised.
          </p>
          <button
            onClick={() => {
              this.setState({ hasError: false });
              window.location.href = '/';
            }}
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 'var(--text-base)',
              padding: '0.75rem 2rem',
              border: '2px solid var(--color-accent)',
              borderRadius: 'var(--radius-md)',
              color: 'var(--color-accent)',
              background: 'var(--color-accent-dim)',
              cursor: 'pointer',
            }}
          >
            RESTART
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
