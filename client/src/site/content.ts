import type { AgentName } from '../api/types';
import type { IconName } from './Icon';

export const TITLE = 'ReliefSwarm — Autonomous Emergency Response & Supply Chain Logistics Swarm';

export const TAGLINE =
  'Six AI agents that watch the weather, track every truck, find supplies and route relief around disasters — on their own';

/** The problem statement, line by line. */
export const MANIFESTO = [
  'Cyclones, floods and earthquakes cut roads.',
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
  label: string;
  tile: string;
  icon: IconName;
  /** A see-through gadget photo for the agent, with its text alternative. */
  gadget?: { src: string; alt: string };
}

export const TILES: Tile[] = [
  {
    kind: 'Agent',
    name: 'Weather Sentinel',
    does: 'Monitors weather conditions and turns storms and heavy rain into hazard-zone alerts.',
    label: 'Rain',
    tile: '#4aa3ff',
    icon: 'rain',
    gadget: {
      src: '/agents/weather.webp',
      alt: 'A see-through handheld weather station with a wind gauge',
    },
  },
  {
    kind: 'Agent',
    name: 'Fleet Tracker',
    does: 'Monitors vehicle locations, loads and which trucks are stuck.',
    label: 'Fleet',
    tile: '#9ff27a',
    icon: 'truck',
    gadget: { src: '/agents/fleet.webp', alt: 'A see-through walkie-talkie GPS tracker' },
  },
  {
    kind: 'Agent',
    name: 'Supply Scout',
    does: 'Identifies available supplies in the nearest safe warehouse.',
    label: 'Stock',
    tile: '#ff6a1a',
    icon: 'box',
    gadget: {
      src: '/agents/supply.webp',
      alt: 'A see-through first-aid crate packed with supplies',
    },
  },
  {
    kind: 'Agent',
    name: 'Route Planner',
    does: 'Determines safe delivery routes that avoid every blocked or flooded road.',
    label: 'Route',
    tile: '#c9a7ff',
    icon: 'route',
    gadget: { src: '/agents/route.webp', alt: 'A see-through GPS unit showing a route map' },
  },
  {
    kind: 'Agent',
    name: 'Needs Assessor',
    does: 'Ranks relief requests by people affected, medical need and waiting time.',
    label: 'Needs',
    tile: '#ff8fd0',
    icon: 'sos',
    gadget: {
      src: '/agents/needs.webp',
      alt: 'A rugged see-through field tablet with a checklist',
    },
  },
  {
    kind: 'Agent',
    name: 'Coordinator',
    does: 'Autonomously coordinates relief orders and deliveries, and explains each decision.',
    label: 'Orders',
    tile: '#3fe0c5',
    icon: 'spark',
    gadget: {
      src: '/agents/coordinator.webp',
      alt: 'A see-through radio transceiver with glowing circuits',
    },
  },
  {
    kind: 'Google Cloud',
    name: 'Gemini',
    does: 'Function-calling brain of the Coordinator, with a rule-based safety net.',
    label: 'Gemini',
    tile: '#ffc2a1',
    icon: 'spark',
  },
  {
    kind: 'Google Cloud',
    name: 'Maps Platform',
    does: 'A real map of the disaster zone with hazards, warehouses and trucks.',
    label: 'Maps',
    tile: '#8ad1ff',
    icon: 'pin',
  },
  {
    kind: 'Google Cloud',
    name: 'Routes API',
    does: 'Alternative road routes, filtered to the ones that stay clear of hazards.',
    label: 'Roads',
    tile: '#ff4b3a',
    icon: 'route',
  },
  {
    kind: 'Google Cloud',
    name: 'Weather API',
    does: 'Live rainfall readings that feed the Weather Sentinel.',
    label: 'Sky',
    tile: '#ffb000',
    icon: 'rain',
  },
  {
    kind: 'Google Cloud',
    name: 'Firestore',
    does: 'Durable log of every agent event and relief order.',
    label: 'Log',
    tile: '#9ff27a',
    icon: 'db',
  },
  {
    kind: 'Google Cloud',
    name: 'Cloud Run',
    does: 'Serves the app and the live event stream, scaling to zero.',
    label: 'Run',
    tile: '#c9a7ff',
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
