import type { Config } from '../config.js';
import { createGeminiClient } from './gemini.js';
import { createRoutesProvider, graphRoutes } from './routes.js';
import { createStore, MemoryStore } from './store.js';
import { createWeatherProvider } from './weather.js';

/** Set up the configured Gemini, weather, routing and storage services for the simulation. */
export function createServices(config: Config) {
  const gemini = createGeminiClient(config);
  const weather = createWeatherProvider(
    config.WEATHER_MODE === 'live' ? config.GOOGLE_MAPS_API_KEY : undefined,
  );
  const routes = createRoutesProvider(config.GOOGLE_MAPS_API_KEY);
  const store = createStore(config);
  return {
    gemini,
    weather,
    routes,
    store,
    status: {
      routes: routes === graphRoutes ? 'graph' : 'google-routes',
      store: store instanceof MemoryStore ? 'memory' : 'firestore',
    },
  };
}
