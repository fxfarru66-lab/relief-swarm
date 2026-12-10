import { pino } from 'pino';

const severity: Record<string, string> = {
  trace: 'DEBUG',
  debug: 'DEBUG',
  info: 'INFO',
  warn: 'WARNING',
  error: 'ERROR',
  fatal: 'CRITICAL',
};

export const logger = pino({
  messageKey: 'message',
  formatters: { level: (level) => ({ severity: severity[level] }) },
  timestamp: pino.stdTimeFunctions.isoTime,
});
