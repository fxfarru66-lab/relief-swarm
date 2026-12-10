import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../../api/client';
import { SUPPLY_ITEMS, type SupplyItem } from '../../api/types';
import { AREAS } from '../content';

type Errors = Partial<Record<'location' | 'peopleAffected' | 'items' | 'note' | 'form', string>>;

function fromServer(fieldErrors: Record<string, string[]>): Errors {
  const out: Errors = {};
  for (const [path, messages] of Object.entries(fieldErrors)) {
    const field = path.split('.')[0];
    const key =
      field === 'location' || field === 'peopleAffected' || field === 'items' || field === 'note'
        ? field
        : 'form';
    out[key] ??= messages[0];
  }
  return out;
}

/** Anyone can report people who need help; the Needs Assessor picks it up on the next tick. */
export function RequestForm({ onCreated }: { onCreated: () => void }) {
  const [area, setArea] = useState<string>(AREAS[0].name);
  const [people, setPeople] = useState('120');
  const [picked, setPicked] = useState<Partial<Record<SupplyItem, string>>>({
    water: '200',
    food: '100',
  });
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setDone(null);
    const place = AREAS.find((a) => a.name === area) ?? AREAS[0];
    const items = Object.entries(picked).map(([item, qty]) => ({
      item: item as SupplyItem,
      qty: Number(qty),
    }));
    const next: Errors = {};
    const headcount = Number(people);
    if (!Number.isInteger(headcount) || headcount < 1)
      next.peopleAffected = 'Enter how many people need help (1 or more).';
    if (!items.length) next.items = 'Choose at least one supply.';
    else if (items.some((i) => !Number.isInteger(i.qty) || i.qty < 1))
      next.items = 'Each quantity must be a whole number, 1 or more.';
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const created = await api.addRequest({
        location: { lat: place.lat, lng: place.lng },
        peopleAffected: headcount,
        items,
        note: note.trim() || undefined,
      });
      setDone(
        `Request ${created.id} received for ${place.name}. The Needs Assessor will prioritise it.`,
      );
      setNote('');
      onCreated();
    } catch (error) {
      setErrors(
        error instanceof ApiError && Object.keys(error.fieldErrors).length
          ? fromServer(error.fieldErrors)
          : { form: 'Could not send the request. Please try again.' },
      );
    } finally {
      setBusy(false);
    }
  }

  const describe = (key: keyof Errors) => (errors[key] ? `req-${key}-error` : undefined);

  return (
    <section id="report" className="cc-panel" aria-labelledby="request-form-title">
      <header>
        <div>
          <h3 id="request-form-title">Report people who need help</h3>
          <p className="cc-sub">Adds a live relief request to the scenario.</p>
        </div>
      </header>
      <form className="cc-form" onSubmit={submit} noValidate>
        <div className="cc-field">
          <label htmlFor="req-area">Area</label>
          <select
            id="req-area"
            value={area}
            onChange={(e) => setArea(e.target.value)}
            aria-describedby={describe('location')}
          >
            {AREAS.map((a) => (
              <option key={a.name}>{a.name}</option>
            ))}
          </select>
          {errors.location && (
            <p className="cc-field-error" id="req-location-error">
              {errors.location}
            </p>
          )}
          <label htmlFor="req-people">People affected</label>
          <input
            id="req-people"
            type="number"
            inputMode="numeric"
            min={1}
            required
            value={people}
            onChange={(e) => setPeople(e.target.value)}
            aria-invalid={Boolean(errors.peopleAffected)}
            aria-describedby={describe('peopleAffected')}
          />
          {errors.peopleAffected && (
            <p className="cc-field-error" id="req-peopleAffected-error">
              {errors.peopleAffected}
            </p>
          )}
        </div>

        <div className="cc-field">
          <fieldset aria-describedby={describe('items')}>
            <legend>Supplies needed</legend>
            {SUPPLY_ITEMS.map((item) => {
              const on = picked[item] !== undefined;
              return (
                <div className="cc-item" key={item}>
                  <input
                    id={`req-item-${item}`}
                    type="checkbox"
                    checked={on}
                    onChange={() =>
                      setPicked((p) => {
                        if (!on) return { ...p, [item]: '50' };
                        return Object.fromEntries(
                          Object.entries(p).filter(([key]) => key !== item),
                        ) as Partial<Record<SupplyItem, string>>;
                      })
                    }
                  />
                  <label htmlFor={`req-item-${item}`}>{item}</label>
                  <input
                    type="number"
                    min={1}
                    aria-label={`Quantity of ${item}`}
                    disabled={!on}
                    value={picked[item] ?? ''}
                    onChange={(e) => setPicked((p) => ({ ...p, [item]: e.target.value }))}
                  />
                </div>
              );
            })}
          </fieldset>
          {errors.items && (
            <p className="cc-field-error" id="req-items-error">
              {errors.items}
            </p>
          )}
        </div>

        <div className="cc-field">
          <label htmlFor="req-note">Note (optional)</label>
          <textarea
            id="req-note"
            rows={4}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            aria-describedby={describe('note') ?? 'req-note-hint'}
          />
          <span className="cc-hint" id="req-note-hint">
            For example: elderly residents, no road access from the north.
          </span>
          {errors.note && (
            <p className="cc-field-error" id="req-note-error">
              {errors.note}
            </p>
          )}
        </div>

        <div className="cc-form-actions">
          <button type="submit" className="btn-glass btn-glass--dark" disabled={busy}>
            {busy ? 'Sending…' : 'Send relief request'}
          </button>
          <p role="status">{done && <span className="cc-ok">{done}</span>}</p>
          {errors.form && (
            <p className="cc-field-error" role="alert">
              {errors.form}
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
