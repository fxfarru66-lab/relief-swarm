import type { SimulationState } from '../../api/types';
import { dispatchRows } from './derive';

export function DispatchBoard({ state }: { state: SimulationState }) {
  const rows = dispatchRows(state);

  return (
    <section className="cc-panel cc-board" aria-labelledby="board-title">
      <h3 id="board-title">Dispatch board</h3>
      {rows.length ? (
        <div
          className="cc-board-scroll"
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Focus lets keyboard users scroll the table horizontally.
          tabIndex={0}
          role="region"
          aria-label="Dispatch board table"
        >
          <table>
            <caption className="sr-only">
              Every relief order: truck, warehouse, destination, route and status
            </caption>
            <thead>
              <tr>
                {['Truck', 'From', 'To', 'Load', 'Route', 'Status', 'Directions'].map((column) => (
                  <th key={column} scope="col">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row">{row.truck}</th>
                  <td>{row.from}</td>
                  <td>{row.to}</td>
                  <td>{row.load}</td>
                  <td>{row.route}</td>
                  <td>{row.status}</td>
                  <td>
                    <a href={row.directionsUrl} target="_blank" rel="noopener noreferrer">
                      Open in Google Maps
                      <span className="sr-only"> for {row.truck} (opens in a new tab)</span>
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No trucks are out right now. New orders appear here as the agents dispatch them.</p>
      )}
    </section>
  );
}
