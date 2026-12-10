import { pino } from 'pino';

const severity: Record<string, string> = {
  trace: 'DEBUG',
  debug: 'DEBUG',
  info: 'INFO',
  warn: 'WARNING',
  error: 'ERROR',
  fatal: 'CRITICAL',
};

/** Structured JSON logger whose levels map to Cloud Logging severities. */
export const logger = pino({
  level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === 'test' ? 'silent' : 'info'),
  messageKey: 'message',
  formatters: { level: (level) => ({ severity: severity[level] }) },
  timestamp: pino.stdTimeFunctions.isoTime,
});
