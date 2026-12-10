import type { SimulationState } from '../../api/types';
import { REQUEST_STATUS, requestState, VEHICLE_STATUS } from './derive';

export function FleetTable({ state }: { state: SimulationState }) {
  const routes = new Map(state.routes.map((r) => [r.id, r]));
  return (
    <div className="cc-panel cc-table-wrap">
      <table className="cc-table">
        <caption>Relief fleet</caption>
        <thead>
          <tr>
            <th scope="col">Truck</th>
            <th scope="col">Status</th>
            <th scope="col">Load</th>
            <th scope="col">Route</th>
          </tr>
        </thead>
        <tbody>
          {state.vehicles.map((v) => {
            const route = v.routeId ? routes.get(v.routeId) : undefined;
            const pct = Math.round((v.loadKg / v.capacityKg) * 100);
            return (
              <tr key={v.id}>
                <th scope="row">{v.label}</th>
                <td>
                  <span className="cc-badge" data-tone={VEHICLE_STATUS[v.status].tone}>
                    {VEHICLE_STATUS[v.status].text}
                  </span>
                </td>
                <td className="num">
                  <span className="cc-bar" aria-hidden="true">
                    <span style={{ width: `${pct}%` }} />
                  </span>
                  {v.loadKg.toLocaleString('en-IN')} / {v.capacityKg.toLocaleString('en-IN')} kg
                </td>
                <td className="num">
                  {route
                    ? `${route.distanceKm.toFixed(1)} km · ${Math.round(route.etaMin)} min${
                        route.avoidedHazardIds.length ? ' · avoids flood' : ''
                      }`
                    : '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function RequestsTable({ state }: { state: SimulationState }) {
  return (
    <div className="cc-panel cc-table-wrap">
      <table className="cc-table">
        <caption>Relief requests</caption>
        <thead>
          <tr>
            <th scope="col">Request</th>
            <th scope="col">People</th>
            <th scope="col">Needs</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {[...state.requests].reverse().map((r) => {
            const s = REQUEST_STATUS[requestState(state, r.id)];
            return (
              <tr key={r.id}>
                <th scope="row">{r.id}</th>
                <td className="num">{r.peopleAffected.toLocaleString('en-IN')}</td>
                <td>{r.items.map((i) => `${i.item} ×${i.qty}`).join(', ')}</td>
                <td>
                  <span className="cc-badge" data-tone={s.tone}>
                    {s.text}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const STOCK_ITEMS = ['water', 'food', 'medical', 'blankets', 'fuel'] as const;

/** What each warehouse can still send — what the Supply Scout searches. */
export function WarehouseTable({ state }: { state: SimulationState }) {
  return (
    <div className="cc-panel cc-table-wrap">
      <table className="cc-table">
        <caption>Warehouse stock (units)</caption>
        <thead>
          <tr>
            <th scope="col">Warehouse</th>
            {STOCK_ITEMS.map((item) => (
              <th scope="col" key={item}>
                {item}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {state.suppliers.map((s) => (
            <tr key={s.id}>
              <th scope="row">{s.name}</th>
              {STOCK_ITEMS.map((item) => (
                <td className="num" key={item}>
                  {(s.inventory[item] ?? 0).toLocaleString('en-IN')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
