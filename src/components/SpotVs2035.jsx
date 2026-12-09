import { useEffect, useMemo, useState } from 'react';

/* Explorer · "Spot price on a day: 2026 vs. 2035"
   Actual Swiss day-ahead price for a chosen date (public/pfc2035/spot_ch_actual.json, appended daily by the
   GitHub job) against the three 2035 model scenarios for the same calendar date
   (public/pfc2035/scenario_2035_hourly.json). KPI: PV capture rate = PV-weighted price ÷ day-average price. */

const DATA_URL = `${import.meta.env.BASE_URL}pfc2035/`;
const v = typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : '';
const TZ = 'Europe/Zurich';
const ACTUAL_COLOR = 'var(--text-primary)';
const PV_COLOR = 'var(--series-4)';
const fmtLocal = new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
const localParts = (ms) => { const s = fmtLocal.format(new Date(ms)); return { date: s.slice(0, 10), hour: +s.slice(11, 13) }; };
const nf = (x, d = 0) => (x == null || Number.isNaN(x) ? '–' : x.toLocaleString('de-CH', { minimumFractionDigits: d, maximumFractionDigits: d }));
const dmy = (s) => s.split('-').reverse().join('.');
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const weekday = (s) => WD[new Date(`${s}T12:00:00Z`).getUTCDay()];
const todayLocal = () => localParts(Date.now()).date;
const addDays = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/* 24 values by local hour (DST: the doubled hour is averaged, the missing hour stays null) */
function byHour(startMs, values, from, to, date) {
  const sum = Array(24).fill(0); const n = Array(24).fill(0);
  for (let i = Math.max(0, from); i < Math.min(values.length, to); i++) {
    const t = localParts(startMs + i * 3600e3);
    if (t.date !== date || values[i] == null) continue;
    sum[t.hour] += values[i]; n[t.hour] += 1;
  }
  return sum.map((s, h) => (n[h] ? s / n[h] : null));
}

function capture(price, pv) {
  let pp = 0; let ps = 0; let sum = 0; let k = 0;
  for (let h = 0; h < 24; h++) {
    if (price[h] == null) continue;
    sum += price[h]; k += 1;
    if (pv?.[h] != null && pv[h] > 0) { pp += pv[h] * price[h]; ps += pv[h]; }
  }
  const avg = k ? sum / k : null;
  if (!ps || avg == null) return { avg, pvAvg: null, rate: null };
  const pvAvg = pp / ps;
  return { avg, pvAvg, rate: Math.abs(avg) < 5 ? null : (pvAvg / avg) * 100 };
}

function niceTicks(min, max, n = 5) {
  const span = max - min || 1; const step0 = span / n;
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= step0);
  const t = [];
  for (let x = Math.floor(min / step) * step; x <= max + 1e-9; x += step) t.push(+x.toFixed(6));
  if (t[t.length - 1] < max) t.push(+(t[t.length - 1] + step).toFixed(6));
  return t;
}

function DayChart({ series, pv, pvLabel }) {
  const [hi, setHi] = useState(null);
  const W = 760; const H = 300; const m = { l: 48, r: 48, t: 22, b: 28 };
  const pw = W - m.l - m.r; const ph = H - m.t - m.b;
  const all = series.flatMap((s) => s.values).filter((x) => x != null);
  const ticks = niceTicks(Math.min(0, ...all), Math.max(...all));
  const lo = ticks[0]; const top = ticks[ticks.length - 1];
  const x = (h) => m.l + (h / 23) * pw;
  const y = (val) => m.t + (1 - (val - lo) / (top - lo)) * ph;
  const pvMax = Math.max(0.001, ...(pv || []).filter((p) => p != null));
  const pvTicks = niceTicks(0, pvMax, 3);
  const yPv = (g) => m.t + (1 - g / pvTicks[pvTicks.length - 1]) * ph;
  const path = (vals) => vals.map((val, h) => (val == null ? '' : `${h && vals[h - 1] != null ? 'L' : 'M'}${x(h).toFixed(1)},${y(val).toFixed(1)}`)).join('');
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const h = Math.round((((e.clientX - r.left) / r.width) * W - m.l) / pw * 23);
    setHi(h >= 0 && h <= 23 ? h : null);
  };
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} onMouseMove={onMove} onMouseLeave={() => setHi(null)} role="img" aria-label="Hourly spot price, actual day vs. 2035 scenarios">
        {pv && (
          <path d={`M${x(0)},${yPv(0)} ${pv.map((g, h) => `L${x(h).toFixed(1)},${yPv(g || 0).toFixed(1)}`).join(' ')} L${x(23)},${yPv(0)} Z`} fill={PV_COLOR} opacity="0.16" />
        )}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} className={t === 0 ? 'axis' : 'grid'} />
            <text x={m.l - 6} y={y(t) + 4} textAnchor="end" className="tick">{nf(t)}</text>
          </g>
        ))}
        <text x={4} y={12} className="tick">€/MWh</text>
        {pv && pvTicks.map((t) => <text key={`pv${t}`} x={W - m.r + 6} y={yPv(t) + 4} className="tick" style={{ fill: 'var(--series-4)' }}>{nf(t, t < 1 ? 1 : 0)}</text>)}
        {pv && <text x={W - 4} y={12} textAnchor="end" className="tick" style={{ fill: 'var(--series-4)' }}>PV GW</text>}
        {Array.from({ length: 24 }, (_, h) => (h % 3 === 0 ? <text key={h} x={x(h)} y={H - 8} textAnchor="middle" className="tick">{String(h).padStart(2, '0')}h</text> : null))}
        {series.map((s) => (
          <path key={s.name} d={path(s.values)} fill="none" stroke={s.color} strokeWidth={s.bold ? 3 : 2} strokeLinejoin="round" strokeDasharray={s.dash} />
        ))}
        {hi != null && (
          <g>
            <line x1={x(hi)} x2={x(hi)} y1={m.t} y2={H - m.b} className="crosshair" />
            {series.map((s) => (s.values[hi] == null ? null : <circle key={s.name} cx={x(hi)} cy={y(s.values[hi])} r="4" fill={s.color} />))}
          </g>
        )}
        <rect x={m.l} y={m.t} width={pw} height={ph} fill="transparent" />
      </svg>
      {hi != null && (
        <div className="tooltip" style={{ left: `${(x(hi) / W) * 100}%` }}>
          <div className="tt-title">{String(hi).padStart(2, '0')}:00–{String(hi + 1).padStart(2, '0')}:00</div>
          {series.map((s) => (s.values[hi] == null ? null : <div key={s.name} className="tt-row"><i style={{ background: s.color }} />{s.name}<b>{nf(s.values[hi], 1)} €/MWh</b></div>))}
          {pv?.[hi] != null && <div className="tt-row"><i style={{ background: PV_COLOR }} />{pvLabel}<b>{nf(pv[hi], 2)} GW</b></div>}
        </div>
      )}
    </div>
  );
}

export default function SpotVs2035() {
  const [act, setAct] = useState(null);
  const [scn, setScn] = useState(null);
  const [date, setDate] = useState(null);
  useEffect(() => {
    fetch(`${DATA_URL}spot_ch_actual.json?v=${v}`).then((r) => (r.ok ? r.json() : null)).then(setAct).catch(() => setAct(null));
    fetch(`${DATA_URL}scenario_2035_hourly.json?v=${v}`).then((r) => (r.ok ? r.json() : null)).then(setScn).catch(() => setScn(null));
  }, []);
  const days = act?.days || [];
  const byDate = useMemo(() => Object.fromEntries(days.map((d) => [d.d, d])), [days]);
  const minD = days[0]?.d; const maxD = days[days.length - 1]?.d;
  const today = todayLocal();
  const defaultDate = byDate[today] ? today : [...days].reverse().find((d) => d.d <= today)?.d || maxD;
  const sel = date && byDate[date] ? date : defaultDate;

  const view = useMemo(() => {
    if (!sel || !scn || !byDate[sel]) return null;
    const a = byDate[sel];
    const t0 = Date.parse(a.t0);
    const price = byHour(t0, a.p, 0, a.p.length, sel);
    let d35 = `2035${sel.slice(4)}`;
    if (sel.slice(5) === '02-29') d35 = '2035-02-28';
    const start = Date.parse(scn.start_utc.replace(' ', 'T'));
    const doy = Math.round((Date.parse(`${d35}T00:00:00Z`) - Date.parse('2035-01-01T00:00:00Z')) / 864e5);
    const from = doy * 24 - 3; const to = doy * 24 + 28;
    const sc = scn.scenarios.map((s) => {
      const p = byHour(start, s.price, from, to, d35);
      const pv = s.pv ? byHour(start, s.pv, from, to, d35) : null;
      return { ...s, p, pvDay: pv, cap: capture(p, pv) };
    });
    const pvActual = a.pv ? byHour(t0, a.pv, 0, a.pv.length, sel) : null;
    const pvFallback = !pvActual;
    const pvForCap = pvActual || sc[0].pvDay;
    return { a, price, d35, sc, pvActual, pvFallback, cap: capture(price, pvForCap) };
  }, [sel, scn, byDate]);

  if (act === null && scn === null) return null;
  if (!view) return <section className="panel spot35"><p className="muted">Loading spot prices…</p></section>;
  const { price, d35, sc, pvActual, pvFallback, cap } = view;
  const year = sel.slice(0, 4);
  const series = [
    { name: `Actual ${year}`, color: ACTUAL_COLOR, values: price, bold: true },
    ...sc.map((s) => ({ name: `${s.short} 2035`, color: s.color, values: s.p })),
  ];
  const pvShade = pvActual || sc[0].pvDay;
  const step = (n) => { const d = addDays(sel, n); if (d >= minD && d <= maxD) setDate(d); };
  const delta = (r) => (r == null || cap.rate == null ? null : r - cap.rate);
  return (
    <section className="panel spot35">
      <div className="spot35-head">
        <div>
          <h2>Spot price on a day · {year} vs. 2035 scenarios</h2>
          <p className="muted">Actual Swiss day-ahead price against our three 2035 scenarios for the same calendar date. KPI: <b>PV capture rate</b> — what solar earns per MWh relative to the day's average price.</p>
        </div>
        <div className="spot35-date" role="group" aria-label="Date">
          <button className="btn" onClick={() => step(-1)} disabled={sel <= minD} aria-label="Previous day">‹</button>
          <input type="date" value={sel} min={minD} max={maxD} onChange={(e) => e.target.value && setDate(e.target.value)} />
          <button className="btn" onClick={() => step(1)} disabled={sel >= maxD} aria-label="Next day">›</button>
          <button className="btn" onClick={() => setDate(defaultDate)} disabled={sel === defaultDate}>Today</button>
        </div>
      </div>
      <div className="spot35-body">
        <div>
          <DayChart series={series} pv={pvShade} pvLabel={pvFallback ? 'PV 2035 BAU (shape)' : `PV ${year}`} />
          <div className="line-legend">
            {series.map((s) => <span key={s.name} className="lg"><svg width="22" height="8" aria-hidden="true"><line x1="1" x2="21" y1="4" y2="4" stroke={s.color} strokeWidth={s.bold ? 3 : 2} /></svg>{s.name}</span>)}
            <span className="lg"><i style={{ background: PV_COLOR, opacity: 0.35, borderRadius: 2 }} />{pvFallback ? 'PV shape (2035 BAU — no PV data for this day yet)' : `PV production ${year}`}</span>
          </div>
        </div>
        <div className="spot35-kpis">
          <div className="spot35-kpi actual">
            <span className="k-l">PV capture rate · {weekday(sel)} {dmy(sel)}</span>
            <span className="k-v">{cap.rate == null ? 'n/a' : `${nf(cap.rate, 0)} %`}</span>
            <span className="k-s">PV {nf(cap.pvAvg, 0)} · day Ø {nf(cap.avg, 0)} €/MWh{pvFallback ? ' · PV shape from model' : ''}</span>
          </div>
          {sc.map((s) => (
            <div key={s.id} className="spot35-kpi" style={{ borderLeftColor: s.color }}>
              <span className="k-l">{s.short} · {weekday(d35)} {dmy(d35)}</span>
              <span className="k-v">{s.cap.rate == null ? 'n/a' : `${nf(s.cap.rate, 0)} %`}
                {delta(s.cap.rate) != null && <small className={Math.round(delta(s.cap.rate)) < 0 ? 'neg' : Math.round(delta(s.cap.rate)) > 0 ? 'pos' : ''}> {Math.round(delta(s.cap.rate)) === 0 ? '±' : delta(s.cap.rate) > 0 ? '+' : '−'}{nf(Math.abs(delta(s.cap.rate)), 0)} pp vs. {year}</small>}</span>
              <span className="k-s">PV {nf(s.cap.pvAvg, 0)} · day Ø {nf(s.cap.avg, 0)} €/MWh · whole year {nf(s.solar_capture_year, 0)} %</span>
            </div>
          ))}
        </div>
      </div>
      <p className="foot">
        PV capture rate = Σ(PV × price) ÷ Σ PV ÷ day-average price; below 100 % means solar hours are cheaper than the day on average (n/a when the day averages near 0 €/MWh).
        Actual: ENTSO-E / Energy-Charts day-ahead CH, updated every morning. 2035: model price per hour as the mean of weather years 2023–2025, same calendar date — the weekday differs ({weekday(sel)} vs. {weekday(d35)}), which matters on weekends.
        The 2035 curve is the expected price, averaged over three weather years, so it is smoother than any real day: on sunny days its capture rate is higher than a single weather year would give — compare with the scenario's whole-year rate.
      </p>
    </section>
  );
}
