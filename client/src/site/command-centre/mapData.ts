import type { SimulationState } from '../../api/types';
import { requestState } from './derive';

export const CENTER = { lat: 13.025, lng: 80.232 };
export const ZOOM = 13;
export const C = {
  hazard: '#ff3b30',
  route: '#0a84ff',
  warehouse: '#0a8f7a',
  waiting: '#ff9f0a',
  delivered: '#30a14e',
  truck: '#0d0d0d',
  blocked: '#ff3b30',
};

/** Everything drawn on the map, in one plain list both map engines consume. */
export function shapes(state: SimulationState) {
  return {
    hazards: state.hazards.map((h) => ({
      id: h.id,
      path: h.polygon,
      title: `${h.name}: severity ${h.severity}/5`,
    })),
    routes: state.routes.map((r) => ({ id: r.id, path: r.path })),
    points: [
      ...state.suppliers.map((s) => ({
        id: s.id,
        at: s.location,
        color: C.warehouse,
        r: 8,
        title: `Warehouse: ${s.name}`,
      })),
      ...state.requests.map((q) => {
        const done = requestState(state, q.id) === 'delivered';
        return {
          id: q.id,
          at: q.location,
          color: done ? C.delivered : C.waiting,
          r: 6,
          title: `${q.peopleAffected} people — ${done ? 'delivered' : 'waiting'}`,
        };
      }),
      ...state.vehicles.map((v) => ({
        id: v.id,
        at: v.position,
        color: v.status === 'blocked' ? C.blocked : C.truck,
        r: 7,
        title: `${v.label}: ${v.status}`,
      })),
    ],
  };
}

/** Plain-language summary: the text alternative for both map engines. */
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function describeMap(state: SimulationState) {
  const blocked = state.vehicles.filter((v) => v.status === 'blocked').length;
  return `${count(state.hazards.length, 'hazard zone')}, ${count(state.vehicles.length, 'truck')} (${blocked} blocked), ${count(state.suppliers.length, 'warehouse')}, ${count(state.requests.length, 'relief request')} and ${count(state.routes.length, 'safe route')} around Guindy, Saidapet and Adyar.`;
}
