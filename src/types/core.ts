/**
 * Core Steam API types used across all managers
 */

/**
 * Options for initializing the Steam API
 */
export interface SteamInitOptions {
  /** Steam App ID */
  appId: number;
}

/**
 * Current Steam connection status
 */
export interface SteamStatus {
  initialized: boolean;
  appId: number;
  steamId: string;
}

/**
 * Log levels used by the library
 */
export type SteamLogLevel = 'debug' | 'info' | 'warn' | 'error';

/**
 * Destination for the library's log output, set with `setLogger()`
 *
 * Any object shaped like `console` works: `console` itself, pino, winston,
 * electron-log, log4js, or a hand-written object. Arguments are passed through
 * unformatted, exactly as the library would pass them to `console`.
 */
export interface SteamLogSink {
  debug(...args: unknown[]): void;
  info(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  error(...args: unknown[]): void;
}
