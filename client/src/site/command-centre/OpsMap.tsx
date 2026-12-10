import { useId, useMemo, useState } from 'react';
import type { SimulationState } from '../../api/types';
import { AREAS } from '../content';
import { projector, requestState, VEHICLE_STATUS } from './derive';

const fmt = (n: number) => n.toFixed(3);

/** Schematic operations map of the flooded district, with a table view of the same data. */
export function OpsMap({ state }: { state: SimulationState }) {
  const [asTable, setAsTable] = useState(false);
  const titleId = useId();
  const descId = useId();
  const p = useMemo(
    () =>
      projector([
        ...state.roadGraph.nodes,
        ...state.suppliers.map((s) => s.location),
        ...state.requests.map((r) => r.location),
      ]),
    [state.roadGraph.nodes, state.suppliers, state.requests],
  );
  const pt = (ll: { lat: number; lng: number }) =>
    `${p.x(ll.lng).toFixed(1)},${p.y(ll.lat).toFixed(1)}`;
  const blocked = state.vehicles.filter((v) => v.status === 'blocked').length;
  const summary =
    `${state.hazards.length} flood zone${state.hazards.length === 1 ? '' : 's'}, ` +
    `${state.vehicles.length} trucks (${blocked} blocked), ${state.suppliers.length} warehouses and ` +
    `${state.requests.length} relief requests in southern Chennai.`;

  return (
    <section className="cc-panel" aria-labelledby={titleId}>
      <header>
        <div>
          <h3 id={titleId}>Operations map</h3>
          <p className="cc-sub" id={descId}>
            {summary}
          </p>
        </div>
        <button
          type="button"
          className="btn"
          aria-pressed={asTable}
          onClick={() => setAsTable((v) => !v)}
        >
          {asTable ? 'Show as map' : 'Show as table'}
        </button>
      </header>

      {asTable ? (
        <div className="cc-table-wrap">
          <table className="cc-table">
            <caption className="sr-only">Everything on the operations map</caption>
            <thead>
              <tr>
                <th scope="col">Type</th>
                <th scope="col">Name</th>
                <th scope="col">Location</th>
                <th scope="col">Detail</th>
              </tr>
            </thead>
            <tbody>
              {state.hazards.map((h) => (
                <tr key={h.id}>
                  <td>Flood zone</td>
                  <th scope="row">{h.name}</th>
                  <td>{h.polygon.length}-point area</td>
                  <td>
                    Severity {h.severity}/5 · {h.cause}
                  </td>
                </tr>
              ))}
              {state.suppliers.map((s) => (
                <tr key={s.id}>
                  <td>Warehouse</td>
                  <th scope="row">{s.name}</th>
                  <td>
                    {fmt(s.location.lat)}, {fmt(s.location.lng)}
                  </td>
                  <td>
                    {Object.values(s.inventory).reduce((a, b) => a + (b ?? 0), 0)} units in stock
                  </td>
                </tr>
              ))}
              {state.vehicles.map((v) => (
                <tr key={v.id}>
                  <td>Truck</td>
                  <th scope="row">{v.label}</th>
                  <td>
                    {fmt(v.position.lat)}, {fmt(v.position.lng)}
                  </td>
                  <td>{VEHICLE_STATUS[v.status].text}</td>
                </tr>
              ))}
              {state.requests.map((r) => (
                <tr key={r.id}>
                  <td>Request</td>
                  <th scope="row">{r.id}</th>
                  <td>
                    {fmt(r.location.lat)}, {fmt(r.location.lng)}
                  </td>
                  <td>{r.peopleAffected} people</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <svg
          className="cc-map"
          viewBox={`0 0 ${p.width} ${p.height}`}
          role="img"
          aria-labelledby={`${titleId} ${descId}`}
        >
          <g aria-hidden="true">
            {state.roadGraph.edges.map(([a, b], i) => (
              <line
                key={i}
                className="road"
                x1={p.x(a.lng)}
                y1={p.y(a.lat)}
                x2={p.x(b.lng)}
                y2={p.y(b.lat)}
              />
            ))}
            {AREAS.map((a) => (
              <text
                key={a.name}
                className="area-label"
                x={p.x(a.lng)}
                y={p.y(a.lat) - 16}
                textAnchor="middle"
              >
                {a.name}
              </text>
            ))}
            {state.hazards.map((h) => (
              <polygon
                key={h.id}
                className="hazard"
                points={h.polygon.map(pt).join(' ')}
                fillOpacity={0.12 + h.severity * 0.06}
              >
                <title>{`${h.name}: severity ${h.severity}/5`}</title>
              </polygon>
            ))}
            {state.routes.map((r) => (
              <polyline
                key={r.id}
                className={`route ${r.safe ? 'safe' : 'unsafe'}`}
                points={r.path.map(pt).join(' ')}
              />
            ))}
            {state.suppliers.map((s) => (
              <rect
                key={s.id}
                className="supplier"
                x={p.x(s.location.lng) - 9}
                y={p.y(s.location.lat) - 9}
                width={18}
                height={18}
                rx={4}
              >
                <title>{s.name}</title>
              </rect>
            ))}
            {state.requests.map((r) => (
              <circle
                key={r.id}
                className={`request ${requestState(state, r.id) === 'delivered' ? 'served' : ''}`}
                cx={p.x(r.location.lng)}
                cy={p.y(r.location.lat)}
                r={7}
              >
                <title>{`${r.id}: ${r.peopleAffected} people`}</title>
              </circle>
            ))}
            {state.vehicles.map((v, i) => (
              <g key={v.id}>
                <circle
                  className={`vehicle ${v.status === 'blocked' ? 'blocked' : ''}`}
                  cx={p.x(v.position.lng)}
                  cy={p.y(v.position.lat)}
                  r={11}
                >
                  <title>{`${v.label}: ${VEHICLE_STATUS[v.status].text}`}</title>
                </circle>
                <text className="vehicle-label" x={p.x(v.position.lng)} y={p.y(v.position.lat)}>
                  {i + 1}
                </text>
              </g>
            ))}
          </g>
        </svg>
      )}

      <ul className="cc-map-legend" aria-label="Map legend">
        <li>
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <rect
              x="1"
              y="1"
              width="16"
              height="16"
              rx="3"
              fill="#ff5a4f"
              fillOpacity="0.4"
              stroke="#ff5a4f"
            />
          </svg>
          Flood zone
        </li>
        <li>
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <circle cx="9" cy="9" r="7" fill="#f6d400" stroke="#0d0d0d" />
          </svg>
          Relief truck
        </li>
        <li>
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <rect x="2" y="2" width="14" height="14" rx="3" fill="#2dd4bf" />
          </svg>
          Warehouse
        </li>
        <li>
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <circle cx="9" cy="9" r="6" fill="none" stroke="#fff" strokeWidth="2" />
          </svg>
          Relief request
        </li>
        <li>
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <line
              x1="1"
              y1="9"
              x2="17"
              y2="9"
              stroke="#2dd4bf"
              strokeWidth="3"
              strokeDasharray="5 3"
            />
          </svg>
          Safe route
        </li>
      </ul>
    </section>
  );
}
