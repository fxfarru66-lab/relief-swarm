/** Real emergency numbers — the scenario is simulated, the numbers are not. */
export function Helplines() {
  return (
    <aside className="helplines" aria-labelledby="helplines-title">
      <h3 id="helplines-title">In a real flood in India, call</h3>
      <ul>
        <li>
          <a href="tel:112">112</a> All emergencies
        </li>
        <li>
          <a href="tel:1070">1070</a> Tamil Nadu disaster control room
        </li>
        <li>
          <a href="tel:1077">1077</a> District disaster helpline
        </li>
      </ul>
      <p>This dashboard replays a simulated flood; it does not dispatch real vehicles.</p>
    </aside>
  );
}
