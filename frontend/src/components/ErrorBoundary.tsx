import { Component, type ReactNode } from 'react';

const CHUNK_ERROR = /dynamically imported module|Loading chunk|Importing a module script failed|error loading dynamically/i;
const RELOAD_KEY = 'ia.chunkReload';

/**
 * Catches render errors so the dashboard never turns into a blank screen.
 * A failed code-chunk load (e.g. after a new deploy) triggers one automatic reload.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) { return { error }; }

  componentDidCatch(error: Error) {
    console.error(error);
    if (CHUNK_ERROR.test(String(error?.message)) && !sessionStorage.getItem(RELOAD_KEY)) {
      sessionStorage.setItem(RELOAD_KEY, '1');
      window.location.reload();
    }
  }

  componentDidMount() { setTimeout(() => sessionStorage.removeItem(RELOAD_KEY), 10000); }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="full-center">
        <div className="card" style={{ maxWidth: 420, textAlign: 'center' }}>
          <h3 className="card-title" style={{ marginBottom: 8 }}>Something went wrong</h3>
          <p className="muted" style={{ marginBottom: 16 }}>This page could not be displayed. Reloading usually fixes it.</p>
          <button className="btn btn-primary btn-md" onClick={() => window.location.reload()}>Reload page</button>
        </div>
      </div>
    );
  }
}
