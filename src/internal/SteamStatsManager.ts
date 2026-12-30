import * as koffi from 'koffi';
import { SteamLibraryLoader } from './SteamLibraryLoader';
import { SteamAPICore } from './SteamAPICore';
import { SteamCallbackPoller } from './SteamCallbackPoller';
import { SteamStat, GlobalStat, GlobalStatHistory, UserStat, NumberOfCurrentPlayersType } from '../types';
import { SteamLogger } from './SteamLogger';

/**
 * NumberOfCurrentPlayers_t - Result of GetNumberOfCurrentPlayers
 * Callback ID: k_iSteamUserStatsCallbacks + 7 = 1107
 */
const NumberOfCurrentPlayers_t = koffi.struct('NumberOfCurrentPlayers_t', {
  m_bSuccess: 'uint8',   // 1 if successful
  m_cPlayers: 'int32'    // Number of players currently playing
});

// Callback ID (k_iSteamUserStatsCallbacks = 1100)
const k_iCallback_NumberOfCurrentPlayers = 1107;

/**
 * SteamStatsManager
 * 
 * Manages all Steam user statistics operations including:
 * - User stats (get/set integer and float values)
 * - Average rate stats (for tracking rates over time)
 * - Friend/user stats (view stats of other players)
 * - Global stats (aggregate statistics across all players)
 * - Global stat history (historical data over time)
 * 
 * Stats are different from achievements - they are numeric values that can increase/decrease
 * and are used for leaderboards, progress tracking, and game analytics.
 * 
 * @example
 * ```typescript
 * const statsManager = new SteamStatsManager(libraryLoader, apiCore);
 * 
 * // Set and get player stats
 * await statsManager.setStatInt('total_kills', 100);
 * const kills = await statsManager.getStatInt('total_kills');
 * 
 * // Get global stats
 * await statsManager.requestGlobalStats(7);
 * const globalKills = await statsManager.getGlobalStatInt('total_kills');
 * ```
 */
export class SteamStatsManager {
  /** Steam library loader for FFI function calls */
  private libraryLoader: SteamLibraryLoader;
  
  /** Steam API core for initialization and callback management */
  private apiCore: SteamAPICore;
  
  /** Callback poller for retrieving async operation results */
  private callbackPoller: SteamCallbackPoller;

  /**
   * Creates a new SteamStatsManager instance
   * 
   * @param libraryLoader - The Steam library loader for FFI calls
   * @param apiCore - The Steam API core for lifecycle management
   */
  constructor(libraryLoader: SteamLibraryLoader, apiCore: SteamAPICore) {
    this.libraryLoader = libraryLoader;
    this.apiCore = apiCore;
    this.callbackPoller = new SteamCallbackPoller(libraryLoader, apiCore);
  }

  // ========================================
  // User Stats Operations (Get/Set)
  // ========================================

  /**
   * Get an integer stat value for the current user
   * 
   * Retrieves a 32-bit integer stat value from Steam. Stats are numeric values
   * that track player progress and can be used for leaderboards and analytics.
   * 
   * @param statName - Name of the stat to retrieve (as defined in Steamworks Partner site)
   * @returns SteamStat object with name, value, and type, or null if not found or on error
   * 
   * @example
   * ```typescript
   * const killsStat = await statsManager.getStatInt('total_kills');
   * if (killsStat) {
   *   console.log(`[Steamworks] ${killsStat.name}: ${killsStat.value}`);
   *   // Access value directly: killsStat.value
   * }
   * ```
   * 
   * @remarks
   * - Returns null if Steam API is not initialized
   * - Stat names are case-sensitive and must match Steamworks configuration
   * - Use getStatFloat() for decimal values
   * - Returns structured SteamStat object with full metadata
   * 
   * Steamworks SDK Functions:
   * - `SteamAPI_ISteamUserStats_GetStatInt32()` - Get int32 stat value
   */
  async getStatInt(statName: string): Promise<SteamStat | null> {
    if (!this.apiCore.isInitialized()) {
      SteamLogger.warn('[Steamworks] Steam API not initialized');
      return null;
    }

    try {
      const userStatsInterface = this.libraryLoader.SteamAPI_SteamUserStats();
      const valueOut = koffi.alloc('int32', 1);
      
      const success = this.libraryLoader.SteamAPI_ISteamUserStats_GetStatInt32(
        userStatsInterface,
        statName,
        valueOut
      );

      if (success) {
        const value = koffi.decode(valueOut, 'int32');
        SteamLogger.debug(`[Steamworks] Got stat "${statName}": ${value}`);
        return {
          name: statName,
          value,
          type: 'int'
        };
      } else {
        SteamLogger.warn(`[Steamworks] Failed to get stat: ${statName}`);
        return null;
      }
    } catch (error: any) {
      SteamLogger.error(`[Steamworks] Error getting stat "${statName}":`, error.message);
      return null;
    }
  }

  /**
   * Get a float stat value for the current user
   * 
   * Retrieves a floating-point stat value from Steam. Use this for stats that
   * require decimal precision (e.g., average accuracy, distance traveled).
   * 
   * @param statName - Name of the stat to retrieve (as defined in Steamworks Partner site)
   * @returns SteamStat object with name, value, and type, or null if not found or on error
   * 
   * @example
   * ```typescript
   * const accuracyStat = await statsManager.getStatFloat('shooting_accuracy');
   * if (accuracyStat) {
   *   console.log(`[Steamworks] ${accuracyStat.name}: ${(accuracyStat.value * 100).toFixed(2)}%`);
   * }
   * ```
   * 
   * @remarks
   * - Returns null if Steam API is not initialized
   * - Use getStatInt() for whole number values
   * - Returns structured SteamStat object with full metadata
   * 
   * Steamworks SDK Functions:
   * - `SteamAPI_ISteamUserStats_GetStatFloat()` - Get float stat value
   */
  async getStatFloat(statName: string): Promise<SteamStat | null> {
    if (!this.apiCore.isInitialized()) {
      SteamLogger.warn('[Steamworks] Steam API not initialized');
      return null;
    }

    try {
      const userStatsInterface = this.libraryLoader.SteamAPI_SteamUserStats();
      const valueOut = koffi.alloc('float', 1);
      
      const success = this.libraryLoader.SteamAPI_ISteamUserStats_GetStatFloat(
        userStatsInterface,
        statName,
        valueOut
      );

      if (success) {
        const value = koffi.decode(valueOut, 'float');
        SteamLogger.debug(`[Steamworks] Got stat "${statName}": ${value}`);
        return {
          name: statName,
          value,
          type: 'float'
        };
      } else {
        SteamLogger.warn(`[Steamworks] Failed to get stat: ${statName}`);
        return null;
      }
    } catch (error: any) {
      SteamLogger.error(`[Steamworks] Error getting stat "${statName}":`, error.message);
      return null;
    }
  }

  /**
   * Set an integer stat value for the current user
   * 
   * Updates a 32-bit integer stat value and immediately stores it to Steam servers.
   * The new value will be visible in your Steam profile and can trigger achievements.
   * 
   * @param statName - Name of the stat to set (as defined in Steamworks Partner site)
   * @param value - Integer value to set
   * @returns true if successful, false otherwise
   * 
   * @example
   * ```typescript
   * // Increment kill count
   * const currentKills = await statsManager.getStatInt('total_kills') || 0;
   * const success = await statsManager.setStatInt('total_kills', currentKills + 1);
   * if (success) {
   *   console.log('[Steamworks] Kill count updated!');
   * }
   * ```
   * 
   * @remarks
   * - Automatically calls StoreStats() to save to Steam servers
   * - Runs callbacks to process the store operation
   * - Can trigger stat-based achievements
   * - Use setStatFloat() for decimal values
   * 
   * Steamworks SDK Functions:
   * - `SteamAPI_ISteamUserStats_SetStatInt32()` - Set int32 stat value
   * - `SteamAPI_ISteamUserStats_StoreStats()` - Store stats to Steam servers
   * - `SteamAPI_RunCallbacks()` - Process Steam callbacks
   */
  async setStatInt(statName: string, value: number): Promise<boolean> {
    if (!this.apiCore.isInitialized()) {
      SteamLogger.warn('[Steamworks] Steam API not initialized');
      return false;
    }

    try {
      const userStatsInterface = this.libraryLoader.SteamAPI_SteamUserStats();
      
      const success = this.libraryLoader.SteamAPI_ISteamUserStats_SetStatInt32(
        userStatsInterface,
        statName,
        value
      );

      if (success) {
        // Store the stats to Steam servers
        const stored = this.libraryLoader.SteamAPI_ISteamUserStats_StoreStats(userStatsInterface);
        if (stored) {
          SteamLogger.debug(`[Steamworks] Set stat "${statName}" to ${value}`);
          // Process callbacks
          this.libraryLoader.SteamAPI_RunCallbacks();
          return true;
        } else {
          SteamLogger.warn(`[Steamworks] Failed to store stat: ${statName}`);
          return false;
        }
      } else {
        SteamLogger.warn(`[Steamworks] Failed to set stat: ${statName}`);
        return false;
      }
    } catch (error: any) {
      SteamLogger.error(`[Steamworks] Error setting stat "${statName}":`, error.message);
      return false;
    }
  }

  /**
   * Set a float stat value for the current user
   * 
   * Updates a floating-point stat value and immediately stores it to Steam servers.
   * Use this for stats requiring decimal precision.
   * 
   * @param statName - Name of the stat to set (as defined in Steamworks Partner site)
   * @param value - Float value to set
   * @returns true if successful, false otherwise
   * 
   * @example
   * ```typescript
   * // Update accuracy based on hits/shots
   * const hits = 85;
   * const shots = 100;
   * const accuracy = hits / shots; // 0.85
   * await statsManager.setStatFloat('shooting_accuracy', accuracy);
   * ```
   * 
   * @remarks
   * - Automatically calls StoreStats() to save to Steam servers
   * - Runs callbacks to process the store operation
   * - Use setStatInt() for whole number values
   * 
   * Steamworks SDK Functions:
   * - `SteamAPI_ISteamUserStats_SetStatFloat()` - Set float stat value
   * - `SteamAPI_ISteamUserStats_StoreStats()` - Store stats to Steam servers
   * - `SteamAPI_RunCallbacks()` - Process Steam callbacks
   */
  async setStatFloat(statName: string, value: number): Promise<boolean> {
    if (!this.apiCore.isInitialized()) {
      SteamLogger.warn('[Steamworks] Steam API not initialized');
      return false;
    }

    try {
      const userStatsInterface = this.libraryLoader.SteamAPI_SteamUserStats();
      
      const success = this.libraryLoader.SteamAPI_ISteamUserStats_SetStatFloat(
        userStatsInterface,
        statName,
        value
      );

      if (success) {
        // Store the stats to Steam servers
        const stored = this.libraryLoader.SteamAPI_ISteamUserStats_StoreStats(userStatsInterface);
        if (stored) {
          SteamLogger.debug(`[Steamworks] Set stat "${statName}" to ${value}`);
          // Process callbacks
          this.libraryLoader.SteamAPI_RunCallbacks();
          return true;
        } else {
          SteamLogger.warn(`[Steamworks] Failed to store stat: ${statName}`);
          return false;
        }
      } else {
        SteamLogger.warn(`[Steamworks] Failed to set stat: ${statName}`);
        return false;
      }
    } catch (error: any) {
      SteamLogger.error(`[Steamworks] Error setting stat "${statName}":`, error.message);
      return false;
    }
  }

  /**
   * Update an average rate stat
   * 
   * Updates stats that represent rates or averages over time (e.g., "kills per hour",
   * "average speed"). Steam automatically maintains the average calculation.
   * 
   * @param statName - Name of the stat to update (as defined in Steamworks Partner site)
   * @param countThisSession - Count/value for this session (e.g., kills this session)
   * @param sessionLength - Length of session in seconds
   * @returns true if successful, false otherwise
   * 
   * @example
   * ```typescript
   * // Update kills per hour stat
   * const sessionKills = 25;
   * const sessionSeconds = 1800; // 30 minutes
   * await statsManager.updateAvgRateStat('kills_per_hour', sessionKills, sessionSeconds);
   * // Steam calculates: (25 / 1800) * 3600 = 50 kills/hour
   * ```
   * 
   * @remarks
   * - Automatically calls StoreStats() to save to Steam servers
   * - Steam maintains the running average across all sessions
   * - sessionLength should be in seconds
   * - Used for "per hour" or "per game" statistics
   * 
   * Steamworks SDK Functions:
   * - `SteamAPI_ISteamUserStats_UpdateAvgRateStat()` - Update average rate stat
   * - `SteamAPI_ISteamUserStats_StoreStats()` - Store stats to Steam servers
   * - `SteamAPI_RunCallbacks()` - Process Steam callbacks
   */
  async updateAvgRateStat(statName: string, countThisSession: number, sessionLength: number): Promise<boolean> {
    if (!this.apiCore.isInitialized()) {
      SteamLogger.warn('[Steamworks] Steam API not initialized');
      return false;
    }

    try {
      const userStatsInterface = this.libraryLoader.SteamAPI_SteamUserStats();
      
      const success = this.libraryLoader.SteamAPI_ISteamUserStats_UpdateAvgRateStat(
        userStatsInterface,
        statName,
        countThisSession,
        sessionLength
      );

      if (success) {
        // Store the stats to Steam servers
        const stored = this.libraryLoader.SteamAPI_ISteamUserStats_StoreStats(userStatsInterface);
        if (stored) {
          SteamLogger.debug(`[Steamworks] Updated avg rate stat "${statName}": ${countThisSession} over ${sessionLength}s`);
          // Process callbacks
          this.libraryLoader.SteamAPI_RunCallbacks();
          return true;
        } else {
          SteamLogger.warn(`[Steamworks] Failed to store stat: ${statName}`);
          return false;
        }
      } else {
        SteamLogger.warn(`[Steamworks] Failed to update avg rate stat: ${statName}`);
        return false;
      }
    } catch (error: any) {
      SteamLogger.error(`[Steamworks] Error updating avg rate stat "${statName}":`, error.message);
      return false;
    }
  }

  // ========================================
  // Friend/User Stats Operations
  // ========================================

  /**
   * Request stats for another user (friend)
   * 
   * Requests stat data from Steam servers for a specific user. Must be called
   * before getting user stats with getUserStatInt() or getUserStatFloat().
   * This is an asynchronous operation - wait a moment before reading the stats.
   * 
   * @param steamId - Steam ID of the user (as string or BigInt)
   * @returns true if request was sent successfully, false otherwise
   * 
   * @example
   * ```typescript
   * const friendSteamId = '76561198012345678';
   * 
   * // Request the friend's stats
   * const success = await statsManager.requestUserStats(friendSteamId);
   * if (success) {
   *   // Wait a moment for Steam to fetch the data
   *   await new Promise(resolve => setTimeout(resolve, 100));
   *   
   *   // Now get the friend's stats
   *   const friendKills = await statsManager.getUserStatInt(friendSteamId, 'total_kills');
   *   console.log(`[Steamworks] Friend has ${friendKills} kills`);
   * }
   * ```
   * 
   * @remarks
   * - Must be called before getting user stats
   * - Returns true immediately if request was sent (not when data arrives)
   * - Wait 50-100ms after requesting before reading stats
   * - User's stats must be public for this to work
   * 
   * Steamworks SDK Functions:
   * - `SteamAPI_ISteamUserStats_RequestUserStats()` - Request user stats from Steam servers
   */
  async requestUserStats(steamId: string | bigint): Promise<boolean> {
    if (!this.apiCore.isInitialized()) {
      SteamLogger.warn('[Steamworks] Steam API not initialized');
      return false;
    }

    try {
      const userStatsInterface = this.libraryLoader.SteamAPI_SteamUserStats();
      const steamIdBigInt = typeof steamId === 'string' ? BigInt(steamId) : steamId;
      
      const callHandle = this.libraryLoader.SteamAPI_ISteamUserStats_RequestUserStats(
        userStatsInterface,
        steamIdBigInt
      );

      if (callHandle !== BigInt(0)) {
        SteamLogger.debug(`[Steamworks] Requested stats for user: ${steamId}`);
        return true;
      } else {
        SteamLogger.warn(`[Steamworks] Failed to request user stats: ${steamId}`);
        return false;
      }
    } catch (error: any) {
      SteamLogger.error(`[Steamworks] Error requesting user stats:`, error.message);
      return false;
    }
  }

  /**
   * Get an integer stat value for another user (friend)
   * 
   * Retrieves a 32-bit integer stat value for a specific user. Must call
   * requestUserStats() first and wait for the data to arrive.
   * 
   * @param steamId - Steam ID of the user
   * @param statName - Name of the stat to retrieve
   * @returns UserStat object with steamId, name, value, and type, or null if not found or on error
   * 
   * @example
   * ```typescript
   * // Compare your kills to a friend's
   * const friendId = '76561198012345678';
   * await statsManager.requestUserStats(friendId);
   * await new Promise(resolve => setTimeout(resolve, 100));
   * 
   * const myStat = await statsManager.getStatInt('total_kills');
   * const friendStat = await statsManager.getUserStatInt(friendId, 'total_kills');
   * 
   * if (myStat && friendStat) {
   *   console.log(`[Steamworks] You: ${myStat.value}, Friend: ${friendStat.value}`);
   * }
   * ```
   * 
   * @remarks
   * - Must call requestUserStats() first
   * - Wait 50-100ms after requesting before calling this
   * - Returns null if stats haven't arrived yet or user's stats are private
   * - Returns structured UserStat object with full metadata including steamId
   * 
   * Steamworks SDK Functions:
   * - `SteamAPI_ISteamUserStats_GetUserStatInt32()` - Get user's int32 stat value
   */
  async getUserStatInt(steamId: string | bigint, statName: string): Promise<UserStat | null> {
    if (!this.apiCore.isInitialized()) {
      SteamLogger.warn('[Steamworks] Steam API not initialized');
      return null;
    }

    try {
      const userStatsInterface = this.libraryLoader.SteamAPI_SteamUserStats();
      const steamIdBigInt = typeof steamId === 'string' ? BigInt(steamId) : steamId;
      const valueOut = koffi.alloc('int32', 1);
      
      const success = this.libraryLoader.SteamAPI_ISteamUserStats_GetUserStatInt32(
        userStatsInterface,
        steamIdBigInt,
        statName,
        valueOut
      );

      if (success) {
        const value = koffi.decode(valueOut, 'int32');
        SteamLogger.debug(`[Steamworks] Got user stat "${statName}" for ${steamId}: ${value}`);
        return {
          steamId: typeof steamId === 'string' ? steamId : steamId.toString(),
          name: statName,
          value,
          type: 'int'
        };
      } else {
        SteamLogger.warn(`[Steamworks] Failed to get user stat: ${statName}`);
        return null;
      }
    } catch (error: any) {
      SteamLogger.error(`[Steamworks] Error getting user stat "${statName}":`, error.message);
      return null;
    }
  }

  /**
   * Get a float stat value for another user (friend)
   * 
   * Retrieves a floating-point stat value for a specific user. Must call
   * requestUserStats() first and wait for the data to arrive.
   * 
   * @param steamId - Steam ID of the user
   * @param statName - Name of the stat to retrieve
   * @returns UserStat object with steamId, name, value, and type, or null if not found or on error
   * 
   * @example
   * ```typescript
   * // Compare accuracy with a friend
   * const friendId = '76561198012345678';
   * await statsManager.requestUserStats(friendId);
   * await new Promise(resolve => setTimeout(resolve, 100));
   * 
   * const friendStat = await statsManager.getUserStatFloat(friendId, 'shooting_accuracy');
   * if (friendStat) {
   *   console.log(`[Steamworks] Friend accuracy: ${(friendStat.value * 100).toFixed(2)}%`);
   * }
   * ```
   * 
   * @remarks
   * - Must call requestUserStats() first
   * - Wait 50-100ms after requesting before calling this
   * - Returns null if stats haven't arrived yet or user's stats are private
   * - Returns structured UserStat object with full metadata including steamId
   * 
   * Steamworks SDK Functions:
   * - `SteamAPI_ISteamUserStats_GetUserStatFloat()` - Get user's float stat value
   */
  async getUserStatFloat(steamId: string | bigint, statName: string): Promise<UserStat | null> {
    if (!this.apiCore.isInitialized()) {
      SteamLogger.warn('[Steamworks] Steam API not initialized');
      return null;
    }

    try {
      const userStatsInterface = this.libraryLoader.SteamAPI_SteamUserStats();
      const steamIdBigInt = typeof steamId === 'string' ? BigInt(steamId) : steamId;
      const valueOut = koffi.alloc('float', 1);
      
      const success = this.libraryLoader.SteamAPI_ISteamUserStats_GetUserStatFloat(
        userStatsInterface,
        steamIdBigInt,
        statName,
        valueOut
      );

      if (success) {
        const value = koffi.decode(valueOut, 'float');
        SteamLogger.debug(`[Steamworks] Got user stat "${statName}" for ${steamId}: ${value}`);
        return {
          steamId: typeof steamId === 'string' ? steamId : steamId.toString(),
          name: statName,
          value,
          type: 'float'
        };
      } else {
        SteamLogger.warn(`[Steamworks] Failed to get user stat: ${statName}`);
        return null;
      }
    } catch (error: any) {
      SteamLogger.error(`[Steamworks] Error getting user stat "${statName}":`, error.message);
      return null;
    }
  }

  // ========================================
  // Global Stats Operations
  // ========================================

  /**
   * Request global stats data from Steam
   * 
   * Requests aggregated statistics across all players from Steam servers.
   * Optionally includes historical data for trend analysis.
   * Must be called before getting global stats.
   * 
   * @param historyDays - Number of days of history to retrieve (0-60, default: 0)
   * @returns true if request was sent successfully, false otherwise
   * 
   * @example
   * ```typescript
   * // Request current global stats (no history)
   * await statsManager.requestGlobalStats(0);
   * 
   * // Request with 7 days of history for trends
   * await statsManager.requestGlobalStats(7);
   * await new Promise(resolve => setTimeout(resolve, 100));
   * 
   * const totalKills = await statsManager.getGlobalStatInt('total_kills');
   * console.log(`[Steamworks] All players combined: ${totalKills} kills`);
   * ```
   * 
   * @remarks
   * - Must be called before getting global stats
   * - Returns true immediately if request was sent (not when data arrives)
   * - Wait 50-100ms after requesting before reading stats
   * - historyDays is automatically clamped to 0-60 range
   * - Historical data allows tracking trends over time
   * 
   * Steamworks SDK Functions:
   * - `SteamAPI_ISteamUserStats_RequestGlobalStats()` - Request global stats from Steam servers
   */
  async requestGlobalStats(historyDays: number = 0): Promise<boolean> {
    if (!this.apiCore.isInitialized()) {
      SteamLogger.warn('[Steamworks] Steam API not initialized');
      return false;
    }

    try {
      // Limit history days to 0-60
      const days = Math.max(0, Math.min(60, historyDays));
      
      const userStatsInterface = this.libraryLoader.SteamAPI_SteamUserStats();
      
      const callHandle = this.libraryLoader.SteamAPI_ISteamUserStats_RequestGlobalStats(
        userStatsInterface,
        days
      );

      if (callHandle !== BigInt(0)) {
        SteamLogger.debug(`[Steamworks] Requested global stats with ${days} days of history`);
        return true;
      } else {
        SteamLogger.warn(`[Steamworks] Failed to request global stats`);
        return false;
      }
    } catch (error: any) {
      SteamLogger.error(`[Steamworks] Error requesting global stats:`, error.message);
      return false;
    }
  }

  /**
   * Get a global stat value (64-bit integer)
   * 
   * Retrieves an aggregated integer stat value across all players.
   * Must call requestGlobalStats() first and wait for the data to arrive.
   * 
   * @param statName - Name of the global stat to retrieve
   * @returns GlobalStat object with name, value, and type, or null if not found or on error
   * 
   * @example
   * ```typescript
   * // Get total kills across all players
   * await statsManager.requestGlobalStats();
   * await new Promise(resolve => setTimeout(resolve, 100));
   * 
   * const globalStat = await statsManager.getGlobalStatInt('total_kills');
   * if (globalStat) {
   *   console.log(`[Steamworks] ${globalStat.name}: ${globalStat.value}`);
   * }
   * ```
   * 
   * @remarks
   * - Must call requestGlobalStats() first
   * - Wait 50-100ms after requesting before calling this
   * - Useful for tracking game-wide statistics
   * - Returns structured GlobalStat object with full metadata
   * - Value is number (BigInt converted to number for consistency)
   * 
   * Steamworks SDK Functions:
   * - `SteamAPI_ISteamUserStats_GetGlobalStatInt64()` - Get global int64 stat value
   */
  async getGlobalStatInt(statName: string): Promise<GlobalStat | null> {
    if (!this.apiCore.isInitialized()) {
      SteamLogger.warn('[Steamworks] Steam API not initialized');
      return null;
    }

    try {
      const userStatsInterface = this.libraryLoader.SteamAPI_SteamUserStats();
      const valueOut = koffi.alloc('int64', 1);
      
      const success = this.libraryLoader.SteamAPI_ISteamUserStats_GetGlobalStatInt64(
        userStatsInterface,
        statName,
        valueOut
      );

      if (success) {
        const value = koffi.decode(valueOut, 'int64');
        SteamLogger.debug(`[Steamworks] Got global stat "${statName}": ${value}`);
        return {
          name: statName,
          value: Number(value),
          type: 'int64'
        };
      } else {
        SteamLogger.warn(`[Steamworks] Failed to get global stat: ${statName}`);
        return null;
      }
    } catch (error: any) {
      SteamLogger.error(`[Steamworks] Error getting global stat "${statName}":`, error.message);
      return null;
    }
  }

  /**
   * Get a global stat value (double-precision float)
   * 
   * Retrieves an aggregated floating-point stat value across all players.
   * Must call requestGlobalStats() first and wait for the data to arrive.
   * Use this for averages or stats requiring decimal precision.
   * 
   * @param statName - Name of the global stat to retrieve
   * @returns GlobalStat object with name, value, and type, or null if not found or on error
   * 
   * @example
   * ```typescript
   * // Get average accuracy across all players
   * await statsManager.requestGlobalStats();
   * await new Promise(resolve => setTimeout(resolve, 100));
   * 
   * const avgStat = await statsManager.getGlobalStatDouble('average_accuracy');
   * if (avgStat) {
   *   console.log(`[Steamworks] ${avgStat.name}: ${(avgStat.value * 100).toFixed(2)}%`);
   * }
   * ```
   * 
   * @remarks
   * - Use for stats requiring decimal precision
   * - Must call requestGlobalStats() first
   * - Wait 50-100ms after requesting before calling this
   * - Perfect for calculating game-wide averages
   * - Returns structured GlobalStat object with full metadata
   * 
   * Steamworks SDK Functions:
   * - `SteamAPI_ISteamUserStats_GetGlobalStatDouble()` - Get global double stat value
   */
  async getGlobalStatDouble(statName: string): Promise<GlobalStat | null> {
    if (!this.apiCore.isInitialized()) {
      SteamLogger.warn('[Steamworks] Steam API not initialized');
      return null;
    }

    try {
      const userStatsInterface = this.libraryLoader.SteamAPI_SteamUserStats();
      const valueOut = koffi.alloc('double', 1);
      
      const success = this.libraryLoader.SteamAPI_ISteamUserStats_GetGlobalStatDouble(
        userStatsInterface,
        statName,
        valueOut
      );

      if (success) {
        const value = koffi.decode(valueOut, 'double');
        SteamLogger.debug(`[Steamworks] Got global stat "${statName}": ${value}`);
        return {
          name: statName,
          value,
          type: 'double'
        };
      } else {
        SteamLogger.warn(`[Steamworks] Failed to get global stat: ${statName}`);
        return null;
      }
    } catch (error: any) {
      SteamLogger.error(`[Steamworks] Error getting global stat "${statName}":`, error.message);
      return null;
    }
  }

  /**
   * Get global stat history for an integer stat
   * 
   * Retrieves historical daily values for a global stat. Array index [0] is today,
   * [1] is yesterday, etc. Useful for tracking trends and creating graphs.
   * 
   * @param statName - Name of the global stat
   * @param days - Number of days of history to retrieve (1-60, default: 7)
   * @returns GlobalStatHistory object with name, history array, and type, or null if error
   * 
   * @example
   * ```typescript
   * // Get 7 days of global kill history
   * await statsManager.requestGlobalStats(7);
   * await new Promise(resolve => setTimeout(resolve, 100));
   * 
   * const history = await statsManager.getGlobalStatHistoryInt('total_kills', 7);
   * if (history) {
   *   console.log(`[Steamworks] ${history.name} history (${history.type}):`);
   *   history.history.forEach((kills, index) => {
   *     const daysAgo = index === 0 ? 'today' : `${index} days ago`;
   *     console.log(`[Steamworks]   ${daysAgo}: ${kills} kills`);
   *   });
   * }
   * ```
   * 
   * @remarks
   * - Array index [0] = today, [1] = yesterday, etc.
   * - Must call requestGlobalStats(days) first with same or greater number of days
   * - Returns structured GlobalStatHistory object with full metadata
   * - Values are numbers (BigInt converted to number for consistency)
   * - Maximum 60 days of history (automatically clamped)
   * - Perfect for trend analysis and visualizations
   * 
   * Steamworks SDK Functions:
   * - `SteamAPI_ISteamUserStats_GetGlobalStatHistoryInt64()` - Get historical int64 values
   */
  async getGlobalStatHistoryInt(statName: string, days: number = 7): Promise<GlobalStatHistory | null> {
    if (!this.apiCore.isInitialized()) {
      SteamLogger.warn('[Steamworks] Steam API not initialized');
      return null;
    }

    try {
      // Limit to 60 days
      const numDays = Math.max(1, Math.min(60, days));
      
      const userStatsInterface = this.libraryLoader.SteamAPI_SteamUserStats();
      const historyOut = koffi.alloc('int64', numDays);

      // cubData is the buffer size in BYTES, not the element count (isteamuserstats.h)
      const elementsReturned = this.libraryLoader.SteamAPI_ISteamUserStats_GetGlobalStatHistoryInt64(
        userStatsInterface,
        statName,
        historyOut,
        numDays * 8
      );

      if (elementsReturned > 0) {
        const history: number[] = [];
        for (let i = 0; i < elementsReturned; i++) {
          history.push(Number(koffi.decode(historyOut, i * 8, 'int64')));  // Convert BigInt to number
        }
        SteamLogger.debug(`[Steamworks] Got ${elementsReturned} days of history for "${statName}"`);
        return {
          name: statName,
          history,
          type: 'int64'
        };
      } else {
        SteamLogger.warn(`[Steamworks] Failed to get global stat history: ${statName}`);
        return null;
      }
    } catch (error: any) {
      SteamLogger.error(`[Steamworks] Error getting global stat history "${statName}":`, error.message);
      return null;
    }
  }

  /**
   * Get global stat history for a floating-point stat
   * 
   * Retrieves historical daily values for a global stat with decimal precision.
   * Array index [0] is today, [1] is yesterday, etc. Ideal for tracking averages
   * and rates over time.
   * 
   * @param statName - Name of the global stat
   * @param days - Number of days of history to retrieve (1-60, default: 7)
   * @returns GlobalStatHistory object with name, history array, and type, or null if error
   * 
   * @example
   * ```typescript
   * // Track average accuracy trend over 30 days
   * await statsManager.requestGlobalStats(30);
   * await new Promise(resolve => setTimeout(resolve, 100));
   * 
   * const history = await statsManager.getGlobalStatHistoryDouble('average_accuracy', 30);
   * if (history) {
   *   console.log(`[Steamworks] ${history.name} trend (${history.type}):`);
   *   history.history.forEach((accuracy, index) => {
   *     if (index % 7 === 0) { // Weekly intervals
   *       console.log(`[Steamworks]   Week ${index/7}: ${(accuracy * 100).toFixed(2)}%`);
   *     }
   *   });
   * }
   * ```
   * 
   * @remarks
   * - Array index [0] = today, [1] = yesterday, etc.
   * - Must call requestGlobalStats(days) first with same or greater number of days
   * - Returns structured GlobalStatHistory object with full metadata
   * - Returns floating-point values for decimal precision
   * - Maximum 60 days of history (automatically clamped)
   * - Perfect for tracking averages, rates, and percentages over time
   * 
   * Steamworks SDK Functions:
   * - `SteamAPI_ISteamUserStats_GetGlobalStatHistoryDouble()` - Get historical double values
   */
  async getGlobalStatHistoryDouble(statName: string, days: number = 7): Promise<GlobalStatHistory | null> {
    if (!this.apiCore.isInitialized()) {
      SteamLogger.warn('[Steamworks] Steam API not initialized');
      return null;
    }

    try {
      // Limit to 60 days
      const numDays = Math.max(1, Math.min(60, days));
      
      const userStatsInterface = this.libraryLoader.SteamAPI_SteamUserStats();
      const historyOut = koffi.alloc('double', numDays);

      // cubData is the buffer size in BYTES, not the element count (isteamuserstats.h)
      const elementsReturned = this.libraryLoader.SteamAPI_ISteamUserStats_GetGlobalStatHistoryDouble(
        userStatsInterface,
        statName,
        historyOut,
        numDays * 8
      );

      if (elementsReturned > 0) {
        const history: number[] = [];
        for (let i = 0; i < elementsReturned; i++) {
          history.push(koffi.decode(historyOut, i * 8, 'double'));
        }
        SteamLogger.debug(`[Steamworks] Got ${elementsReturned} days of history for "${statName}"`);
        return {
          name: statName,
          history,
          type: 'double'
        };
      } else {
        SteamLogger.warn(`[Steamworks] Failed to get global stat history: ${statName}`);
        return null;
      }
    } catch (error: any) {
      SteamLogger.error(`[Steamworks] Error getting global stat history "${statName}":`, error.message);
      return null;
    }
  }

  // ========================================
  // Player Count Operations
  // ========================================

  /**
   * Get the number of players currently playing the game
   * 
   * Retrieves the total number of players currently playing the game globally,
   * including both online and offline modes. This is an asynchronous operation
   * that queries Steam servers and waits for the result.
   * 
   * @returns Promise resolving to number of current players, or null on error
   * 
   * @example
   * ```typescript
   * const playerCount = await steam.stats.getNumberOfCurrentPlayers();
   * if (playerCount !== null) {
   *   console.log(`[Steamworks] ${playerCount.toLocaleString()} players currently playing!`);
   * }
   * ```
   * 
   * @remarks
   * - This queries Steam servers and waits for the response (typically 50-500ms)
   * - Includes both online and offline players
   * - Returns null if Steam API is not initialized
   * - Returns null if request fails or times out
   * - Useful for displaying "X players online" in game UI
   * - Data is cached by Steam for a short period to reduce server load
   * 
   * Steamworks SDK Functions:
   * - `SteamAPI_ISteamUserStats_GetNumberOfCurrentPlayers()` - Request current player count
   * - `ISteamUtils::IsAPICallCompleted()` - Check if callback completed
   * - `ISteamUtils::GetAPICallResult()` - Retrieve callback result
   * 
   * Callback: `NumberOfCurrentPlayers_t`
   * - `m_bSuccess` - Whether the request was successful
   * - `m_cPlayers` - Number of players currently playing
   */
  async getNumberOfCurrentPlayers(): Promise<number | null> {
    if (!this.apiCore.isInitialized()) {
      SteamLogger.warn('[Steamworks] Steam API not initialized');
      return null;
    }

    try {
      const userStatsInterface = this.libraryLoader.SteamAPI_SteamUserStats();
      
      const callHandle = this.libraryLoader.SteamAPI_ISteamUserStats_GetNumberOfCurrentPlayers(
        userStatsInterface
      );

      if (callHandle === BigInt(0)) {
        SteamLogger.error(`[Steamworks] Failed to request number of current players`);
        return null;
      }

      SteamLogger.debug(`[Steamworks] Requesting number of current players...`);

      // Poll for the callback result
      const result = await this.callbackPoller.poll<NumberOfCurrentPlayersType>(
        callHandle,
        NumberOfCurrentPlayers_t,
        k_iCallback_NumberOfCurrentPlayers
      );

      if (!result) {
        SteamLogger.error(`[Steamworks] Failed to get number of current players result`);
        return null;
      }

      if (!result.m_bSuccess) {
        SteamLogger.warn(`[Steamworks] GetNumberOfCurrentPlayers was not successful`);
        return null;
      }

      SteamLogger.debug(`[Steamworks] Current players: ${result.m_cPlayers}`);
      return result.m_cPlayers;
      
    } catch (error: any) {
      SteamLogger.error(`[Steamworks] Error getting number of current players:`, error.message);
      return null;
    }
  }
}

