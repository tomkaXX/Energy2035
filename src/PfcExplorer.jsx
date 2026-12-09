import SpotVs2035 from './components/SpotVs2035.jsx';

/* Tab "PFC explorer": the Swiss Price Forward Curve view — actual Swiss day-ahead prices
   against the three 2035 scenarios, day by day (PV capture rate). */
export default function PfcExplorer() {
  return (
    <div className="app">
      <header className="hdr">
        <div>
          <h1>Swiss Price Forward Curve</h1>
          <p className="lede">Today&apos;s Swiss spot price, hour by hour, against what our BAU, transition and delayed-transition scenarios expect for the same day in 2035.</p>
        </div>
      </header>
      <SpotVs2035 />
    </div>
  );
}
