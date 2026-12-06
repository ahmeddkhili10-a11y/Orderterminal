import { Component, StrictMode, useEffect, type ReactNode } from 'react';
import { PopoutPage } from './pro/Screens';
import { SWARM_WINDOW, SwarmWindow } from './command/SwarmWindow';
import { switchUi } from './pro/ProBar';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { Embed } from './app/Embed';
import { detectSafeMode } from './app/boot';
import { alreadyUnlocked, LockScreen } from './app/LockScreen';
import { followDesktopSeal, useLock } from './app/lock';
import type { VenueId } from './core/types';
import { ADAPTERS } from './exchanges';
import { setSimLoad } from './exchanges/simulator';
import { useSettings, type HistorySource } from './store/settings';
import { FILTERS, THEMES, type FilterId, type ThemeId } from './ui/theme';
import './styles.css';

const params = new URLSearchParams(location.search);

// Shareable state in the URL: ?base=ETH&venue=bybit&agg=binancef,okx&history=none&theme=neon-green&filter=vivid
const s = useSettings.getState();
const venue = params.get('venue') as VenueId | null;
const base = params.get('base');
if (base || (venue && venue in ADAPTERS)) s.setPrimary(base ?? s.base, venue && venue in ADAPTERS ? venue : s.primaryVenue);
const agg = params.get('agg');
if (agg !== null) {
  const list = agg.split(',').filter((v): v is VenueId => v in ADAPTERS);
  s.set({ aggregateVenues: Array.from(new Set([useSettings.getState().primaryVenue, ...list])) });
}
const history = params.get('history') as HistorySource | null;
if (history && ['none', 'exchange', 'byod'].includes(history)) s.set({ historySource: history });
const theme = params.get('theme');
if (theme && theme in THEMES) s.set({ theme: theme as ThemeId });
const filter = params.get('filter');
if (filter && FILTERS.some((f) => f.id === filter)) s.set({ filter: filter as FilterId });

const view = params.get('view');
// ?ui=pro|classic picks the look; the older ?view= links (and tests) mean the classic views
const ui = params.get('ui') ?? (view ? 'classic' : null);
if (ui === 'pro' || ui === 'classic' || ui === 'swarm') switchUi(ui);
const ws = params.get('ws');
if (ws === 'markets' || ws === 'lab' || ws === 'quant') s.set({ workspace: ws });
if (ws === 'meme') s.set({ workspace: 'quant' });
if (ws === 'swarm') switchUi('swarm');
// the crypto terminal (the retired meme command view opens the crypto terminal)
if (view === 'command' || view === 'island') switchUi('swarm');
// view=terminal (as before) or panels: the classic order-flow panels
else if (view === 'terminal' || view === 'panels') s.set({ view: 'terminal', cryptoView: 'panels' });

const simLoad = Number(params.get('simLoad'));
if (simLoad > 1) setSimLoad(simLoad);

detectSafeMode();

// the window watches itself: a hold-up of over a second goes into the app's log (with what the
// computer was doing), at most once every ten seconds — so a freeze can be traced afterwards
try {
  let lastStall = 0;
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      if (e.duration < 1000 || performance.now() - lastStall < 10_000) continue;
      lastStall = performance.now();
      console.warn(`[novus-stall] ${Math.round(e.duration)} ms`);
    }
  }).observe({ type: 'longtask', buffered: false });
} catch {
  /* long tasks are not measured here */
}

const embed = params.get('embed');
// a panel popped out into its own window (see src/pro/Screens.tsx)
const popout = params.get('popout');

/**
 * The terminal mounts only after the ledger key is accepted. It mounts the
 * moment the key is accepted, under the lock screen while that fades out, so
 * the panels are already drawing when the overlay is gone.
 */
function Gate({ children }: { children: ReactNode }) {
  // show the lock screen at once; a window reload while already unlocked skips it.
  // Locking again (top-bar Lock, Ctrl+L, idle, Windows lock) comes back here:
  // the terminal unmounts while data and bots keep running underneath.
  const state = useLock((s) => s.state);
  const lockedAt = useLock((s) => s.lockedAt);
  const setState = useLock((s) => s.set);
  useEffect(() => {
    void alreadyUnlocked().then((o) => o && setState('open'));
    return followDesktopSeal();
  }, [setState]);
  return (
    <>
      {state !== 'locked' && children}
      {state !== 'open' && <LockScreen key={lockedAt ?? 0} onUnlocked={() => setState('opening')} onGone={() => setState('open')} />}
    </>
  );
}

/** Any render error shows a recovery screen instead of a blank window. */
class Crash extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error('render failed', error);
  }
  render() {
    const e = this.state.error;
    if (!e) return this.props.children;
    return (
      <div className="crash">
        <h2>Something went wrong while drawing the terminal</h2>
        <pre>{String(e.stack ?? e.message).slice(0, 1600)}</pre>
        <div className="crash-actions">
          <button className="btn" onClick={() => location.reload()}>
            Reload
          </button>
          <button
            className="btn ghost"
            onClick={() => {
              // a saved layout or setting from an older version is the usual culprit
              for (const k of Object.keys(localStorage)) if (/^(oft-|novus-layout)/.test(k)) localStorage.removeItem(k);
              location.reload();
            }}
          >
            Reset layout & settings, then reload
          </button>
        </div>
        <p className="muted">Your API keys, database and ledger key are not affected by the reset.</p>
      </div>
    );
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Crash>
      <Gate>{popout === SWARM_WINDOW ? <SwarmWindow /> : popout ? <PopoutPage panelId={popout} storeKey={params.get('key') ?? popout} title={params.get('title') ?? popout} cfg={params.get('cfg')} /> : embed ? <Embed panelId={embed} params={params} /> : <App />}</Gate>
    </Crash>
  </StrictMode>,
);
