import { Icon } from './Icon';
import { TILES } from './content';

/** The six agents and six Google services, each agent shown as a see-through gadget. */
export function AgentGrid() {
  return (
    <ul className="ink-grid">
      {TILES.map((t) => (
        <li key={t.name} className={t.gadget ? 'ink-card has-gadget' : 'ink-card'} data-card="">
          {t.gadget && (
            <img
              className="ink-card-gadget"
              src={t.gadget.src}
              alt={t.gadget.alt}
              width={640}
              height={640}
              loading="lazy"
              decoding="async"
            />
          )}
          <article>
            {!t.gadget && <Icon name={t.icon} />}
            <span className="ink-kind">{t.kind}</span>
            <h3>{t.name}</h3>
            <p>{t.does}</p>
          </article>
        </li>
      ))}
    </ul>
  );
}
