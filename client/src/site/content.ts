import type { AgentName } from '../api/types';
import type { IconName } from './Icon';

export const TITLE = 'ReliefSwarm — Autonomous Emergency Response & Supply Chain Logistics Swarm';

export const TAGLINE =
  'Six AI agents that watch the storm, track every truck, find supplies and route relief around floods — on their own';

/** The problem statement, line by line. */
export const MANIFESTO = [
  'Floods cut roads.',
  'Supplies sit in the wrong warehouse.',
  'Our agents monitor weather and vehicle locations,',
  'identify available supplies, plan safe delivery routes',
  'and autonomously coordinate relief orders and deliveries.',
];

export interface Tile {
  kind: 'Agent' | 'Google Cloud';
  name: string;
  /** What it does here, in plain words. */
  does: string;
  icon: IconName;
}

export const TILES: Tile[] = [
  {
    kind: 'Agent',
    name: 'Weather Sentinel',
    does: 'Monitors weather conditions and turns heavy rain into flood-zone alerts.',
    icon: 'rain',
  },
  {
    kind: 'Agent',
    name: 'Fleet Tracker',
    does: 'Monitors vehicle locations, loads and which trucks are stuck.',
    icon: 'truck',
  },
  {
    kind: 'Agent',
    name: 'Supply Scout',
    does: 'Identifies available supplies in the nearest safe warehouse.',
    icon: 'box',
  },
  {
    kind: 'Agent',
    name: 'Route Planner',
    does: 'Determines safe delivery routes that avoid every flooded road.',
    icon: 'route',
  },
  {
    kind: 'Agent',
    name: 'Needs Assessor',
    does: 'Ranks relief requests by people affected, medical need and waiting time.',
    icon: 'sos',
  },
  {
    kind: 'Agent',
    name: 'Coordinator',
    does: 'Autonomously coordinates relief orders and deliveries, and explains each decision.',
    icon: 'spark',
  },
  {
    kind: 'Google Cloud',
    name: 'Gemini',
    does: 'Function-calling brain of the Coordinator, with a rule-based safety net.',
    icon: 'spark',
  },
  {
    kind: 'Google Cloud',
    name: 'Maps Platform',
    does: 'Puts flood zones, warehouses and trucks on the map of Chennai.',
    icon: 'pin',
  },
  {
    kind: 'Google Cloud',
    name: 'Routes API',
    does: 'Alternative road routes, filtered to the ones that stay dry.',
    icon: 'route',
  },
  {
    kind: 'Google Cloud',
    name: 'Weather API',
    does: 'Live rainfall readings that feed the Weather Sentinel.',
    icon: 'rain',
  },
  {
    kind: 'Google Cloud',
    name: 'Firestore',
    does: 'Durable log of every agent event and relief order.',
    icon: 'db',
  },
  {
    kind: 'Google Cloud',
    name: 'Cloud Run',
    does: 'Serves the app and the live event stream, scaling to zero.',
    icon: 'cloud',
  },
];

export const AGENT_LABEL: Record<AgentName, string> = {
  weatherSentinel: 'Weather Sentinel',
  fleetTracker: 'Fleet Tracker',
  supplyScout: 'Supply Scout',
  routePlanner: 'Route Planner',
  needsAssessor: 'Needs Assessor',
  ruleCoordinator: 'Coordinator · rules',
  coordinator: 'Coordinator · Gemini',
};

/** Named places inside the scenario's map, for the new-request form. */
export const AREAS = [
  { name: 'Saidapet', lat: 13.021, lng: 80.223 },
  { name: 'T. Nagar', lat: 13.04, lng: 80.234 },
  { name: 'Kotturpuram', lat: 13.018, lng: 80.241 },
  { name: 'West Mambalam', lat: 13.038, lng: 80.205 },
  { name: 'Guindy', lat: 13.006, lng: 80.22 },
  { name: 'Adyar', lat: 13.004, lng: 80.255 },
] as const;
