import type { ReliefRequest } from '../domain/types.js';
import { agentEvent } from './event.js';

/** Rank requests by people affected, medical supplies needed and time spent waiting. */
export function needsAssessor(requests: readonly ReliefRequest[], ts: string) {
  const now = Date.parse(ts);
  const ranked = requests
    .map((request) => {
      const minutesWaiting = Math.max(
        0,
        Math.floor((now - Date.parse(request.createdAt)) / 60_000),
      );
      const medical = request.items.find(({ item }) => item === 'medical')?.qty ?? 0;
      return { request, score: request.peopleAffected + 10 * medical + minutesWaiting };
    })
    .sort((a, b) => b.score - a.score);
  return {
    ranked,
    events: [
      agentEvent(
        ts,
        'needsAssessor',
        'priority',
        'info',
        `Ranked ${ranked.length} outstanding requests by people affected, medical supplies and minutes waiting.`,
      ),
    ],
  };
}
