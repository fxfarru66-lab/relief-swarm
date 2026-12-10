import type { Config } from '../config.js';
import { createGeminiClient } from './gemini.js';
import { createRoutesProvider, graphRoutes } from './routes.js';
import { createStore, MemoryStore } from './store.js';
import { createOpenMeteoProvider, createWeatherProvider, simulatedWeather } from './weather.js';

function weatherFor(config: Config) {
  if (config.NODE_ENV === 'test') return simulatedWeather;
  if (!config.GOOGLE_MAPS_API_KEY) return createOpenMeteoProvider();
  return config.WEATHER_MODE === 'live'
    ? createWeatherProvider(config.GOOGLE_MAPS_API_KEY)
    : simulatedWeather;
}

/** Set up the configured Gemini, weather, routing and storage services for the simulation. */
export function createServices(config: Config) {
  const gemini = createGeminiClient(config);
  const routes = createRoutesProvider(config.GOOGLE_MAPS_API_KEY);
  const store = createStore(config);
  return {
    gemini,
    weather: weatherFor(config),
    routes,
    store,
    status: {
      routes: routes === graphRoutes ? 'graph' : 'google-routes',
      store: store instanceof MemoryStore ? 'memory' : 'firestore',
    },
  };
}
