import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createApp } from './app.js';
import { readConfig } from './config.js';
import { logger } from './lib/logger.js';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });
const config = readConfig();
createApp(config).listen(config.PORT, '0.0.0.0', () => {
  logger.info({ port: config.PORT }, 'ReliefSwarm listening');
});
