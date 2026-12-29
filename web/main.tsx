import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { nights, parseSearch, scenarios, type Comparison, type Scenario, type Search } from '../server/domain.ts';
import { Scenery } from './Scenery';
import mark from './mark.svg';
import './style.css';

const paths = {
  pin: 'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  date: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M7 3v5m10-5v5M3 11h18',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  sliders: 'M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm8 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  down: 'm6 9 6 6 6-6',
  close: 'M6 6l12 12M6 18 18 6',
  check: 'm4 12 5 5L20 6',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v5m0-9v.2'
};
function Icon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

function day(offset = 0, base?: string) {
  const d = base ? new Date(base + 'T12:00:00') : new Date();
  d.setDate(d.getDate() + offset);
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}
const money = (amount: number) => '₹' + amount.toLocaleString('en-IN');
const dateLabel = (date: string) => new Date(date + 'T12:00:00')
  .toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const cities = ['Jaipur', 'Goa', 'Manali', 'Udaipur'];
type Result = Comparison & { workflowId: string };
type View = { kind: 'idle' | 'loading' | 'cancelled' } | { kind: 'error'; message: string }
  | { kind: 'result'; data: Result; query: Search };

function Results({ data, query }: { data: Result; query: Search }) {
  const count = nights(query);
  const offers = data.reports.flatMap(r => r.status === 'ok' ? [r.hotel.price] : []);
  const saving = offers.length === 2 ? Math.abs(offers[0] - offers[1]) : null;
  return <section className="results" aria-label="Comparison results">
    {data.status === 'found' ? <div className="winner">
      <div><span className="eyebrow"><Icon name="check"/> Best available rate · Supplier {data.best.supplier}</span>
        <h2>{data.best.name}</h2>
        <p>{dateLabel(query.checkIn)} – {dateLabel(query.checkOut)} · {count} {count === 1 ? 'night' : 'nights'}</p></div>
      <div className="amount"><strong>{money(data.best.price)}</strong><p>Total for your stay</p></div>
    </div> : <h2 role="alert">{data.message}</h2>}
    {data.status === 'found' && <p className="notice">
      {saving === null ? 'Only one supplier returned rooms. This is the best available offer.'
        : saving === 0 ? 'Both rates match. Supplier A wins the tie.'
        : money(saving) + ' less than the other supplier’s lowest rate.'}
    </p>}
    {data.reports.map(r => <div className="row" key={r.supplier}>
      <b>Supplier {r.supplier}</b>
      <span>{r.status === 'ok' ? r.hotel.name : r.status === 'failed' ? 'Unavailable'
        : r.status === 'empty' ? 'No rooms' : 'Timed out after 5 seconds'}
        {'attempts' in r && r.attempts > 1 && ' · ' + r.attempts + ' attempts'}</span>
      <b>{r.status === 'ok' ? money(r.hotel.price) : '—'}</b>
    </div>)}
    <small>Workflow ID · {data.workflowId}</small>
  </section>;
}

function App() {
  const [city, setCity] = useState('');
  const [checkIn, setIn] = useState(() => day(1));
  const [checkOut, setOut] = useState(() => day(3));
  const [scenario, setScenario] = useState<Scenario>('standard');
  const [view, setView] = useState<View>({ kind: 'idle' });
  const active = useRef<AbortController | null>(null);
  const info = useRef<HTMLDialogElement>(null);
  const loading = view.kind === 'loading';
  useEffect(() => {
    const abort = () => active.current?.abort();
    window.addEventListener('pagehide', abort);
    return () => { window.removeEventListener('pagehide', abort); abort(); };
  }, []);

  function reset() { setView({ kind: 'idle' }); }
  function cancel() {
    active.current?.abort();
    active.current = null;
    setView({ kind: 'cancelled' });
  }
  async function submit(destination: string) {
    if (active.current) return;
    let query: Search;
    try { query = parseSearch({ city: destination, checkIn, checkOut, scenario }); }
    catch (error) { return setView({ kind: 'error', message: (error as Error).message }); }
    if (checkIn < day()) return setView({ kind: 'error', message: 'Choose today or a future date.' });
    const controller = new AbortController();
    active.current = controller;
    setCity(query.city);
    setView({ kind: 'loading' });
    try {
      const response = await fetch('/api/search-hotels', {
        method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(query)
      });
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok && !data.reports) setView({ kind: 'error', message: data.message || 'Search failed.' });
      else setView({ kind: 'result', data, query });
    } catch {
      if (!controller.signal.aborted) setView({ kind: 'error', message: 'Could not reach the hotel service. Please try again.' });
    } finally {
      if (active.current === controller) active.current = null;
    }
  }
  function onSearch(e: FormEvent) { e.preventDefault(); void submit(city); }

  return <>
    <header><nav className="wrap">
      <div className="brand"><img src={mark} alt=""/>Staywise</div>
      <button className="help" onClick={() => info.current?.showModal()}><Icon name="info"/> How it works</button>
      <label className="mode">
        <Icon name="sliders"/><span>{scenario === 'standard' ? 'Test scenarios' : scenarios[scenario]}</span><Icon name="down"/>
        <select aria-label="Test scenario" value={scenario} disabled={loading}
          onChange={e => { setScenario(e.target.value as Scenario); reset(); }}>
          {Object.entries(scenarios).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
        </select>
      </label>
    </nav></header>
    <main>
      <div className="hero"><div className="wrap landscape">
        <div className="copy"><h1>Find your <em>best rate.</em></h1>
          <p>Compare hotel prices from two suppliers in one search.</p></div>
        <Scenery/>
      </div></div>
      <div className="wrap body">
        <form onSubmit={onSearch} aria-label="Search hotels">
          <label><Icon name="pin"/><span>City</span>
            <input type="text" placeholder="Where to?" autoComplete="address-level2" value={city} maxLength={80}
              required disabled={loading} onChange={e => { setCity(e.target.value); reset(); }}/>
          </label>
          <label><Icon name="date"/><span>Check-in</span>
            <input type="date" required value={checkIn} min={day()} disabled={loading} onChange={e => {
              const date = e.target.value;
              setIn(date);
              if (date && checkOut <= date) setOut(day(1, date));
              reset();
            }}/>
          </label>
          <label><Icon name="date"/><span>Check-out</span>
            <input type="date" required value={checkOut} min={checkIn ? day(1, checkIn) : day(1)} disabled={loading}
              onChange={e => { setOut(e.target.value); reset(); }}/>
          </label>
          <button type="submit" className="primary" disabled={loading}>
            {loading ? <><i className="spinner"/>Searching…</> : <><Icon name="search"/>Compare rates</>}
          </button>
        </form>
        <div aria-live="polite">
          {loading && <section className="feedback"><i className="spinner"/>Checking both suppliers…
            <button onClick={cancel}>Cancel search</button></section>}
          {view.kind === 'error' && <p role="alert" className="error">{view.message}</p>}
          {view.kind === 'cancelled' && <p className="feedback">Search cancelled. You can start another search.</p>}
          {view.kind === 'result' && <Results data={view.data} query={view.query}/>}
        </div>
        {!loading && <section className="destinations"><h2>Popular destinations</h2>
          <div className="cards">{cities.map(name =>
            <button key={name} aria-label={'Search ' + name} onClick={() => void submit(name)}>
              <div><Scenery city={name}/></div><span>{name}<Icon name="arrow"/></span>
            </button>)}</div>
        </section>}
      </div>
    </main>
    <footer className="wrap">Demo rates in INR · Prices cover your full stay</footer>
    <dialog ref={info} aria-labelledby="about">
      <button className="close" onClick={() => info.current?.close()} aria-label="Close"><Icon name="close"/></button>
      <h2 id="about">How it works</h2>
      <p>Enter a city and dates, or select a destination to search with the current dates. All hotels and rates are simulated.</p>
      <p>Temporal checks both suppliers at once. Each gets up to three attempts within five seconds. The cheapest stay wins. Supplier A wins a tie.</p>
      <p>Choose a test scenario to try a delay, an outage or a retry. Cancel a running search to stop both requests.</p>
    </dialog>
  </>;
}

createRoot(document.getElementById('root')!).render(<App/>);
