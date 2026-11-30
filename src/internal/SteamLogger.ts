/**
 * SteamLogger
 *
 * Centralized logging utility for all Steamworks modules.
 * Provides consistent logging across the entire library with configurable debug mode
 * and a pluggable output sink.
 *
 * Features:
 * - Debug logs only show when debug mode is enabled
 * - Errors, warnings and info always display regardless of debug mode
 * - Output goes to the console by default, or to any console-like logger via `setLogger()`
 * - Consistent formatting across all modules
 * - Single point of control for all logging behavior
 *
 * @example
 * ```typescript
 * import { SteamLogger } from './SteamLogger';
 *
 * class MyManager {
 *   someMethod() {
 *     SteamLogger.debug('[MyManager] Doing something...');
 *     SteamLogger.warn('[MyManager] Warning message');
 *     SteamLogger.error('[MyManager] Error message');
 *   }
 * }
 * ```
 */

/** Log levels used by the library */
export type SteamLogLevel = 'debug' | 'info' | 'warn' | 'error';

/**
 * Destination for the library's log output.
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

// Debug uses console.log (not console.debug) to keep the library's historical output.
const consoleSink: SteamLogSink = {
  debug: (...args: unknown[]) => console.log(...args),
  info: (...args: unknown[]) => console.log(...args),
  warn: (...args: unknown[]) => console.warn(...args),
  error: (...args: unknown[]) => console.error(...args),
};

export class SteamLogger {
  /** Global debug mode flag */
  private static debugMode: boolean = false;

  /** Where log output is sent */
  private static sink: SteamLogSink = consoleSink;

  /** Callback to notify when debug mode changes (used by Metal overlay) */
  private static onDebugChangeCallback: ((enabled: boolean) => void) | null = null;

  /**
   * Register a callback for debug mode changes
   * @internal Used by SteamOverlay to sync native debug mode
   */
  static onDebugChange(callback: (enabled: boolean) => void): void {
    SteamLogger.onDebugChangeCallback = callback;
  }

  /**
   * Send all library log output to a custom logger
   *
   * Debug messages still only reach the logger while debug mode is enabled.
   * To let your own logger's level decide what to keep, call `setDebug(true)` as well.
   *
   * If the logger throws, that message is written to the console instead,
   * so a broken logger never breaks a Steam call.
   *
   * Covers the library's JavaScript output. The native overlay modules print
   * directly to the process's stdout and are not routed through the logger.
   *
   * @param logger - A console-like logger, or `null` to restore console output
   *
   * @example
   * ```typescript
   * // pino / winston / electron-log all have debug, info, warn and error methods
   * SteamLogger.setLogger(myLogger);
   * SteamLogger.setDebug(true); // let myLogger's level filter debug output
   *
   * // Or adapt anything else
   * SteamLogger.setLogger({
   *   debug: (...args) => myLog('debug', format(...args)),
   *   info: (...args) => myLog('info', format(...args)),
   *   warn: (...args) => myLog('warn', format(...args)),
   *   error: (...args) => myLog('error', format(...args)),
   * });
   *
   * SteamLogger.setLogger(null); // back to console
   * ```
   */
  static setLogger(logger: SteamLogSink | null): void {
    SteamLogger.sink = logger ?? consoleSink;
  }

  /**
   * Get the logger that currently receives library output
   *
   * @returns The custom logger set with `setLogger()`, or the default console logger
   */
  static getLogger(): SteamLogSink {
    return SteamLogger.sink;
  }

  /**
   * Enable or disable debug logging globally
   *
   * @param enabled - Whether to enable debug logging
   *
   * @example
   * ```typescript
   * SteamLogger.setDebug(true);  // Enable debug logs
   * SteamLogger.setDebug(false); // Disable debug logs
   * ```
   */
  static setDebug(enabled: boolean): void {
    SteamLogger.debugMode = enabled;
    if (enabled) {
      SteamLogger.info('[Steamworks] Debug mode enabled');
    }
    // Notify listeners (e.g., Metal overlay native module)
    if (SteamLogger.onDebugChangeCallback) {
      SteamLogger.onDebugChangeCallback(enabled);
    }
  }

  /**
   * Check if debug mode is enabled
   *
   * @returns true if debug mode is enabled, false otherwise
   */
  static isDebugEnabled(): boolean {
    return SteamLogger.debugMode;
  }

  /**
   * Log debug message (only shows when debug mode is enabled)
   *
   * @param args - Messages to log
   *
   * @example
   * ```typescript
   * SteamLogger.debug('[MyManager] Processing data...');
   * SteamLogger.debug('[MyManager] Value:', someValue);
   * ```
   */
  static debug(...args: any[]): void {
    if (SteamLogger.debugMode) {
      SteamLogger.write('debug', args);
    }
  }

  /**
   * Log error message (always shows regardless of debug mode)
   *
   * @param args - Error messages to log
   *
   * @example
   * ```typescript
   * SteamLogger.error('[MyManager] Failed to load data:', error.message);
   * ```
   */
  static error(...args: any[]): void {
    SteamLogger.write('error', args);
  }

  /**
   * Log warning message (always shows regardless of debug mode)
   *
   * @param args - Warning messages to log
   *
   * @example
   * ```typescript
   * SteamLogger.warn('[MyManager] Deprecated feature used');
   * ```
   */
  static warn(...args: any[]): void {
    SteamLogger.write('warn', args);
  }

  /**
   * Log info message (always shows regardless of debug mode)
   * Useful for important messages that should always be visible
   *
   * @param args - Info messages to log
   *
   * @example
   * ```typescript
   * SteamLogger.info('[MyManager] Connected successfully');
   * ```
   */
  static info(...args: any[]): void {
    SteamLogger.write('info', args);
  }

  private static write(level: SteamLogLevel, args: unknown[]): void {
    const sink = SteamLogger.sink;
    if (sink === consoleSink) {
      consoleSink[level](...args);
      return;
    }
    try {
      sink[level](...args);
    } catch (sinkError) {
      consoleSink.error('[Steamworks] Custom logger threw, writing to console instead:', sinkError);
      consoleSink[level](...args);
    }
  }
}
