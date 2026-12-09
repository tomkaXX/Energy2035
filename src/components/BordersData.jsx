import { useEffect, useMemo, useState } from 'react';
import { BORDER_COLORS } from './SwissMap.jsx';

/* Data tab · Capacity at borders
   Daily cross-border exchange per neighbour (Swissgrid Energieübersicht CH, 2009–2026) and the daily
   day-ahead spot price difference neighbour − CH (Energy-Charts), from public/pfc2035/border_daily.json
   (python -m pfc2035 borders). */

const DATA_URL = `${import.meta.env.BASE_URL}pfc2035/`;
const v = typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : '';
const ORDER = ['DE', 'AT', 'IT', 'FR'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NET_COLOR = 'var(--text-primary)';
const nf = (x, d = 0) => (x == null || Number.isNaN(x) ? '–' : x.toLocaleString('de-CH', { minimumFractionDigits: d, maximumFractionDigits: d }));
const twh = (gwh, d = 1) => nf(gwh / 1000, d);

function niceTicks(min, max, n = 5) {
  const span = max - min || 1;
  const step0 = span / n;
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= step0);
  const t = [];
  for (let x = Math.floor(min / step) * step; x <= max + 1e-9; x += step) t.push(+x.toFixed(6));
  if (t[t.length - 1] < max) t.push(+(t[t.length - 1] + step).toFixed(6));
  return t;
}

const dayDate = (start, i) => { const d = new Date(`${start}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + i); return d; };
const fmtDate = (d) => `${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}.${d.getUTCFullYear()}`;

/* Shared frame: axes, month ticks, crosshair, hover handling. */
function Frame({ n, start, ticks, y, hi, setHi, children, H, unit }) {
  const W = 560; const m = { l: 50, r: 8, t: 22, b: 24 };
  const pw = W - m.l - m.r;
  const x = (i) => m.l + ((i + 0.5) / n) * pw;
  const monthStarts = [];
  for (let i = 0; i < n; i++) { const d = dayDate(start, i); if (d.getUTCDate() === 1) monthStarts.push([i, d.getUTCMonth()]); }
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.floor(((px - m.l) / pw) * n);
    setHi(i >= 0 && i < n ? i : null);
  };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} onMouseMove={onMove} onMouseLeave={() => setHi(null)} role="img">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} className={t === 0 ? 'axis' : 'grid'} />
          <text x={m.l - 6} y={y(t) + 4} textAnchor="end" className="tick">{nf(t)}</text>
        </g>
      ))}
      <text x={4} y={11} className="tick">{unit}</text>
      {monthStarts.map(([i, mo]) => (
        <g key={i}>
          <line x1={m.l + (i / n) * pw} x2={m.l + (i / n) * pw} y1={H - m.b} y2={H - m.b + 4} className="axis" />
          <text x={m.l + (i / n) * pw + 3} y={H - 8} className="tick">{MONTHS[mo]}</text>
        </g>
      ))}
      {children({ x, bw: pw / n, m, W })}
      {hi != null && <line x1={x(hi)} x2={x(hi)} y1={m.t} y2={H - m.b} className="crosshair" />}
      <rect x={m.l} y={m.t} width={pw} height={H - m.t - m.b} fill="transparent" />
    </svg>
  );
}

function FlowChart({ d, start, hi, setHi, range }) {
  const H = 220; const n = d.exp.length;
  const ticks = niceTicks(-range[1], range[0]);
  const lo = ticks[0]; const hiV = ticks[ticks.length - 1];
  const y = (val) => 22 + (1 - (val - lo) / (hiV - lo)) * (H - 22 - 24);
  const net = d.exp.map((e, i) => e - d.imp[i]);
  return (
    <div className="chart">
      <Frame n={n} start={start} ticks={ticks} y={y} hi={hi} setHi={setHi} H={H} unit="MW">
        {({ x, bw }) => (
          <g>
            {d.exp.map((e, i) => (e > 0 ? <rect key={`e${i}`} x={x(i) - bw / 2} width={Math.max(bw - 0.3, 0.6)} y={y(e)} height={y(0) - y(e)} fill={BORDER_COLORS.export} opacity={hi === i ? 1 : 0.8} /> : null))}
            {d.imp.map((im, i) => (im > 0 ? <rect key={`i${i}`} x={x(i) - bw / 2} width={Math.max(bw - 0.3, 0.6)} y={y(0)} height={y(-im) - y(0)} fill={BORDER_COLORS.import} opacity={hi === i ? 1 : 0.8} /> : null))}
            <path d={net.map((val, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(val).toFixed(1)}`).join('')} fill="none" stroke={NET_COLOR} strokeWidth="1.2" strokeLinejoin="round" />
          </g>
        )}
      </Frame>
      {hi != null && (
        <div className="tooltip" style={{ left: `${((50 + ((hi + 0.5) / n) * 502) / 560) * 100}%` }}>
          <div className="tt-title">{fmtDate(dayDate(start, hi))} · daily average</div>
          <div className="tt-row"><i style={{ background: BORDER_COLORS.export }} />Export from CH<b>{nf(d.exp[hi])} MW</b></div>
          <div className="tt-row"><i style={{ background: BORDER_COLORS.import }} />Import to CH<b>{nf(d.imp[hi])} MW</b></div>
          <div className="tt-row"><i style={{ background: NET_COLOR }} />Net<b>{net[hi] >= 0 ? '+' : ''}{nf(net[hi])} MW</b></div>
        </div>
      )}
    </div>
  );
}

function SpreadChart({ d, start, hi, setHi, id }) {
  const H = 220; const n = d.exp.length;
  const vals = d.spread || [];
  const ok = vals.filter((s) => s != null);
  if (!ok.length) return null;
  const ticks = niceTicks(Math.min(0, ...ok), Math.max(0, ...ok));
  const lo = ticks[0]; const hiV = ticks[ticks.length - 1];
  const y = (val) => 22 + (1 - (val - lo) / (hiV - lo)) * (H - 22 - 24);
  return (
    <div className="chart">
      <Frame n={n} start={start} ticks={ticks} y={y} hi={hi} setHi={setHi} H={H} unit="€/MWh">
        {({ x }) => (
          <path d={vals.map((s, i) => (s == null ? '' : `${i && vals[i - 1] != null ? 'L' : 'M'}${x(i).toFixed(1)},${y(s).toFixed(1)}`)).join('')}
            fill="none" stroke="var(--text-primary)" strokeWidth="1.4" strokeLinejoin="round" />
        )}
      </Frame>
      {hi != null && (
        <div className="tooltip" style={{ left: `${((50 + ((hi + 0.5) / n) * 502) / 560) * 100}%` }}>
          <div className="tt-title">{fmtDate(dayDate(start, hi))} · daily average</div>
          <div className="tt-row"><i style={{ background: 'var(--text-primary)' }} />Spot price difference {id}-CH<b>{vals[hi] == null ? 'no data' : `${nf(vals[hi], 1)} €/MWh`}</b></div>
        </div>
      )}
    </div>
  );
}

function Border({ id, name, yr, range }) {
  const [hi, setHi] = useState(null);
  const d = yr.borders[id];
  const sp = (d.spread || []).filter((s) => s != null);
  const spAvg = sp.length ? sp.reduce((a, b) => a + b, 0) / sp.length : null;
  const partial = yr.months < 12 ? ` (${MONTHS[0]}–${MONTHS[yr.months - 1]})` : '';
  return (
    <>
      <section className="panel data-card">
        <div className="dc-head"><h3>{name} · cross-border flow</h3><span className="muted">{yr.year}{partial} · daily average MW</span></div>
        <FlowChart d={d} start={yr.start} hi={hi} setHi={setHi} range={range} />
        <div className="line-legend">
          <span className="lg"><i className="lg-arrow" style={{ background: BORDER_COLORS.export }} />CH → {id} {twh(d.export_gwh)} TWh</span>
          <span className="lg"><i className="lg-arrow" style={{ background: BORDER_COLORS.import }} />{id} → CH {twh(d.import_gwh)} TWh</span>
          <span className="lg"><svg width="18" height="8" aria-hidden="true"><line x1="1" x2="17" y1="4" y2="4" stroke={NET_COLOR} strokeWidth="1.6" /></svg>Net {d.net_gwh >= 0 ? '+' : '−'}{twh(Math.abs(d.net_gwh))} TWh</span>
        </div>
        <p className="foot">Peak quarter-hour: {nf(d.peak_export_mw)} MW to {name}, {nf(d.peak_import_mw)} MW from {name}. Positive = export from Switzerland.</p>
      </section>
      <section className="panel data-card">
        <div className="dc-head"><h3>{name} · spot price difference {id}-CH</h3><span className="muted">{yr.year}{partial} · daily average €/MWh</span></div>
        {sp.length ? <>
          <SpreadChart d={d} start={yr.start} hi={hi} setHi={setHi} id={id} />
          <p className="foot">Average {nf(spAvg, 1)} €/MWh over {sp.length} days{sp.length < d.exp.length ? ` (${d.exp.length - sp.length} days without price data)` : ''}. Positive = {name} more expensive than Switzerland, which tends to pull exports from Switzerland.</p>
        </> : (
          <div className="bx-nodata">
            <b>No price data for {yr.year}</b>
            <span>{id === 'AT' ? 'Austrian prices are not in the model cache yet.' : 'This year is not in the model cache yet.'} Run <code>python -m pfc2035 borders --download-prices</code> to fetch Energy-Charts day-ahead prices (from 2015).</span>
          </div>
        )}
      </section>
    </>
  );
}

export default function BordersData() {
  const [data, setData] = useState(undefined);
  const [year, setYear] = useState(null);
  useEffect(() => {
    fetch(`${DATA_URL}border_daily.json?v=${v}`).then((r) => (r.ok ? r.json() : null)).then(setData).catch(() => setData(null));
  }, []);
  const years = data?.years || [];
  const full = years.filter((y) => y.months === 12);
  const sel = years.find((y) => y.year === year) || full[full.length - 1] || years[years.length - 1];
  // fixed flow scale per border over all years, so the slider shows real changes
  const ranges = useMemo(() => Object.fromEntries(ORDER.map((c) => [c, [
    Math.max(100, ...years.map((y) => Math.max(...y.borders[c].exp))),
    Math.max(100, ...years.map((y) => Math.max(...y.borders[c].imp))),
  ]])), [years]);
  if (data === undefined) return <p className="muted">Loading…</p>;
  if (!data || !sel) return <p className="muted">No border data yet — run <code>python -m pfc2035 borders</code>.</p>;
  const tot = ORDER.reduce((a, c) => ({ ex: a.ex + sel.borders[c].export_gwh, im: a.im + sel.borders[c].import_gwh }), { ex: 0, im: 0 });
  const first = years[0].year; const last = years[years.length - 1].year;
  return (
    <div className="data-grid">
      <section className="panel data-card wide bx-head">
        <div className="dc-head"><h3>Capacity at borders · Germany, Austria, Italy, France</h3><span className="muted">Swissgrid Energieübersicht CH · ENTSO-E / Energy-Charts prices</span></div>
        <label className="ctl bx-slider">
          <span className="ctl-top"><span>Year</span><b>{sel.year}{sel.months < 12 ? ` (Jan–${MONTHS[sel.months - 1]})` : ''}</b></span>
          <input type="range" min={first} max={last} step={1} value={sel.year} onChange={(e) => setYear(+e.target.value)} />
          <span className="bx-year-ends"><span>{first}</span><span>{last}</span></span>
        </label>
        <div className="kpi-row">
          <div className="kpi"><div className="kpi-v">{twh(tot.ex)} TWh</div><div className="kpi-l">Export from CH</div></div>
          <div className="kpi"><div className="kpi-v">{twh(tot.im)} TWh</div><div className="kpi-l">Import to CH</div></div>
          {ORDER.map((c) => (
            <div key={c} className="kpi"><div className="kpi-v">{sel.borders[c].net_gwh >= 0 ? '+' : '−'}{twh(Math.abs(sel.borders[c].net_gwh))} TWh</div><div className="kpi-l">Net with {data.names[c]}</div></div>
          ))}
        </div>
        <p className="foot">Flows are the physical exchange over each border (Swissgrid, “Verbundaustausch”, 15-min data averaged per day); the files hold no NTC capacities. The flow scale per border is fixed over {first}–{last}. Spot price difference = neighbour − CH day-ahead price (ENTSO-E Transparency, gaps filled from Energy-Charts; zones DE-LU, AT, FR, IT-North; DE-AT-LU before 10/2018).</p>
      </section>
      {ORDER.map((c) => <Border key={c} id={c} name={data.names[c]} yr={sel} range={ranges[c]} />)}
    </div>
  );
}
