/**
 * Custom logger (SteamLogger.setLogger) check.
 *
 * Verifies that library log output can be sent to any console-like logger,
 * that debug output still follows setDebug(), that null restores the console,
 * and that a throwing logger never breaks the caller.
 *
 * This does NOT need a running Steam client or the Steamworks SDK.
 *
 * Usage:
 *   ts-node tests/ts/test-logger.ts
 */

import * as assert from 'assert';
import SteamworksSDK, { SteamLogger, SteamLogSink } from '../../src/index';

type Call = [string, ...unknown[]];

interface CaptureSink extends SteamLogSink {
  calls: Call[];
}

function captureSink(): CaptureSink {
  const calls: Call[] = [];
  return {
    calls,
    debug: (...args: unknown[]) => { calls.push(['debug', ...args]); },
    info: (...args: unknown[]) => { calls.push(['info', ...args]); },
    warn: (...args: unknown[]) => { calls.push(['warn', ...args]); },
    error: (...args: unknown[]) => { calls.push(['error', ...args]); },
  };
}

function captureConsole(run: () => void): Call[] {
  const calls: Call[] = [];
  const original = { log: console.log, warn: console.warn, error: console.error };
  console.log = (...args: unknown[]) => { calls.push(['log', ...args]); };
  console.warn = (...args: unknown[]) => { calls.push(['warn', ...args]); };
  console.error = (...args: unknown[]) => { calls.push(['error', ...args]); };
  try {
    run();
  } finally {
    Object.assign(console, original);
  }
  return calls;
}

const tests: { name: string; fn: () => void }[] = [];
function test(name: string, fn: () => void): void {
  tests.push({ name, fn });
}

function reset(): void {
  SteamLogger.setDebug(false);
  SteamLogger.setLogger(null);
}

test('info, warn and error reach the custom logger with raw arguments', () => {
  const sink = captureSink();
  SteamLogger.setLogger(sink);
  const err = new Error('boom');
  SteamLogger.info('[Steamworks] info', 1);
  SteamLogger.warn('[Steamworks] warn', { a: 1 });
  SteamLogger.error('[Steamworks] error', err);
  assert.deepStrictEqual(sink.calls, [
    ['info', '[Steamworks] info', 1],
    ['warn', '[Steamworks] warn', { a: 1 }],
    ['error', '[Steamworks] error', err],
  ]);
  assert.strictEqual(sink.calls[2][2], err, 'Error object should be passed through, not formatted');
});

test('debug reaches the custom logger only while debug mode is on', () => {
  const sink = captureSink();
  SteamLogger.setLogger(sink);
  SteamLogger.debug('[Steamworks] hidden');
  assert.deepStrictEqual(sink.calls, []);
  SteamLogger.setDebug(true);
  sink.calls.length = 0;
  SteamLogger.debug('[Steamworks] shown');
  assert.deepStrictEqual(sink.calls, [['debug', '[Steamworks] shown']]);
});

test('"Debug mode enabled" goes through the custom logger', () => {
  const sink = captureSink();
  SteamLogger.setLogger(sink);
  const consoleCalls = captureConsole(() => SteamLogger.setDebug(true));
  assert.deepStrictEqual(sink.calls, [['info', '[Steamworks] Debug mode enabled']]);
  assert.deepStrictEqual(consoleCalls, []);
});

test('nothing is written to the console while a custom logger is set', () => {
  const sink = captureSink();
  SteamLogger.setLogger(sink);
  SteamLogger.setDebug(true);
  const consoleCalls = captureConsole(() => {
    SteamLogger.debug('d');
    SteamLogger.info('i');
    SteamLogger.warn('w');
    SteamLogger.error('e');
  });
  assert.deepStrictEqual(consoleCalls, []);
  assert.strictEqual(sink.calls.length, 5);
});

test('getLogger returns the current logger', () => {
  const sink = captureSink();
  SteamLogger.setLogger(sink);
  assert.strictEqual(SteamLogger.getLogger(), sink);
  SteamLogger.setLogger(null);
  assert.notStrictEqual(SteamLogger.getLogger(), sink);
});

test('setLogger(null) restores the default console output', () => {
  SteamLogger.setLogger(captureSink());
  SteamLogger.setLogger(null);
  const consoleCalls = captureConsole(() => {
    SteamLogger.setDebug(true);
    SteamLogger.debug('d');
    SteamLogger.info('i');
    SteamLogger.warn('w');
    SteamLogger.error('e');
  });
  assert.deepStrictEqual(consoleCalls, [
    ['log', '[Steamworks] Debug mode enabled'],
    ['log', 'd'],
    ['log', 'i'],
    ['warn', 'w'],
    ['error', 'e'],
  ]);
});

test('a throwing logger falls back to the console and does not throw', () => {
  const thrown = new Error('logger is broken');
  const fail = (): void => { throw thrown; };
  SteamLogger.setLogger({ debug: fail, info: fail, warn: fail, error: fail });
  const consoleCalls = captureConsole(() => {
    assert.doesNotThrow(() => SteamLogger.warn('[Steamworks] still delivered'));
  });
  assert.deepStrictEqual(consoleCalls, [
    ['error', '[Steamworks] Custom logger threw, writing to console instead:', thrown],
    ['warn', '[Steamworks] still delivered'],
  ]);
});

test('steam.setLogger() on the SDK instance routes output the same way', () => {
  const steam = SteamworksSDK.getInstance();
  const sink = captureSink();
  steam.setLogger(sink);
  assert.strictEqual(SteamLogger.getLogger(), sink);
  SteamLogger.info('[Steamworks] via facade');
  assert.deepStrictEqual(sink.calls, [['info', '[Steamworks] via facade']]);
  steam.setLogger(null);
  assert.notStrictEqual(SteamLogger.getLogger(), sink);
});

let failed = 0;
for (const { name, fn } of tests) {
  reset();
  try {
    fn();
    console.log(`✅ ${name}`);
  } catch (error) {
    failed++;
    console.log(`❌ ${name}`);
    console.log(`   ${error instanceof Error ? error.message : String(error)}`);
  }
}
reset();

console.log();
console.log(`${tests.length - failed}/${tests.length} passed`);
process.exit(failed === 0 ? 0 : 1);
