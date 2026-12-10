import { randomUUID } from 'node:crypto';
import { Firestore } from '@google-cloud/firestore';
import { agentEventSchema, type AgentEvent, type Order } from '../domain/types.js';
import type { Config } from '../config.js';

export interface EventStore {
  append(events: AgentEvent[]): Promise<void>;
  /** Newest first, including events emitted at the same simulation time. */
  recent(n: number): Promise<AgentEvent[]>;
  saveOrder(order: Order): Promise<void>;
}

export class MemoryStore implements EventStore {
  private events: AgentEvent[] = [];
  private orders = new Map<string, Order>();
  async append(events: AgentEvent[]) {
    this.events = [...this.events, ...events].slice(-250);
  }
  async recent(n: number) {
    return n > 0 ? this.events.slice(-n).reverse() : [];
  }
  async saveOrder(order: Order) {
    this.orders.set(order.id, order);
  }
}

export class FirestoreStore implements EventStore {
  // Simulation IDs restart at each process launch. Preserve earlier runs in the same collections.
  private readonly run = randomUUID();
  private sequence = 0;
  constructor(private db: Pick<Firestore, 'batch' | 'collection'>) {}
  async append(events: AgentEvent[]) {
    const collection = this.db.collection('events');
    for (let start = 0; start < events.length; start += 500) {
      const batch = this.db.batch();
      for (const event of events.slice(start, start + 500)) {
        const sequence = String(++this.sequence).padStart(12, '0');
        const received = `${Date.now()}-${this.run}-${sequence}`;
        batch.set(collection.doc(this.run + '-' + encodeURIComponent(event.id)), {
          received,
          event,
        });
      }
      await batch.commit();
    }
  }
  async recent(n: number) {
    if (n <= 0) return [];
    const snapshot = await this.db.collection('events').orderBy('received', 'desc').limit(n).get();
    return snapshot.docs.map((doc) => agentEventSchema.parse(doc.data().event));
  }
  async saveOrder(order: Order) {
    const batch = this.db.batch();
    batch.set(this.db.collection('orders').doc(this.run + '-' + order.id), order);
    await batch.commit();
  }
}

/** Choose Firestore or in-memory storage for simulation events and orders. */
export function createStore(config: Config): EventStore {
  return config.STORE === 'firestore' && config.GCP_PROJECT_ID
    ? new FirestoreStore(
        new Firestore({ projectId: config.GCP_PROJECT_ID, ignoreUndefinedProperties: true }),
      )
    : new MemoryStore();
}
