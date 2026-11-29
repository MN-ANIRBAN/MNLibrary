import { supabase } from '../supabase/config';
import { REALTIME } from '../config/security';

/**
 * Creates a resilient Supabase Realtime `postgres_changes` subscription with:
 * - Unique channel names per subscription attempt (prevents HMR / StrictMode collisions)
 * - Generation guard + single-flight exponential backoff (prevents overlapping reconnect storms)
 * - Automatic pause while offline and clean recovery on browser `online` events
 * - Optional `onReconnect` callback to re-fetch missed records after a disconnect
 *
 * @param {Object} options
 * @param {string} options.channelName
 * @param {string} options.table
 * @param {string} [options.event='*']
 * @param {string} [options.schema='public']
 * @param {string} [options.filter]
 * @param {(payload: any) => void} [options.onPayload]
 * @param {() => void} [options.onReconnect]
 * @param {() => void} [options.onMaxRetries]
 * @param {number} [options.maxAttempts]
 * @param {number} [options.baseDelayMs]
 * @returns {() => void} Unsubscribe cleanup function
 */
export function createRealtimeChannel({
  channelName,
  table,
  event = '*',
  schema = 'public',
  filter,
  onPayload,
  onReconnect,
  onMaxRetries,
  maxAttempts = REALTIME.MAX_RECONNECT_ATTEMPTS,
  baseDelayMs = REALTIME.RECONNECT_BASE_MS,
}) {
  let isActive = true;
  let reconnectAttempts = 0;
  let reconnectTimer = null;
  let currentChannel = null;
  let generation = 0;
  let hasSubscribedOnce = false;

  const clearReconnectTimer = () => {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const cleanupCurrentChannel = () => {
    if (currentChannel) {
      const ch = currentChannel;
      currentChannel = null;
      supabase.removeChannel(ch);
    }
  };

  const scheduleReconnect = () => {
    if (!isActive || reconnectTimer) return;

    // Do not burn retry attempts while the browser has no network connection
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return;
    }

    if (reconnectAttempts >= maxAttempts) {
      console.warn(`[${channelName}] Max realtime reconnect attempts (${maxAttempts}) reached.`);
      if (onMaxRetries) onMaxRetries();
      return;
    }

    reconnectAttempts++;
    const delay = baseDelayMs * Math.pow(2, reconnectAttempts - 1);
    console.warn(`[${channelName}] Reconnecting in ${delay}ms (attempt ${reconnectAttempts}/${maxAttempts})`);

    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (!isActive) return;
      cleanupCurrentChannel();
      currentChannel = subscribe();
    }, delay);
  };

  const subscribe = () => {
    if (!isActive) return null;

    const myGeneration = ++generation;
    const uniqueName = `${channelName}:${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    const pgConfig = { event, schema, table };
    if (filter && typeof filter === 'string') {
      pgConfig.filter = filter;
    }

    return supabase
      .channel(uniqueName)
      .on('postgres_changes', pgConfig, (payload) => {
        if (isActive && myGeneration === generation && onPayload) {
          onPayload(payload);
        }
      })
      .subscribe((status) => {
        if (!isActive || myGeneration !== generation) return;

        if (status === 'SUBSCRIBED') {
          const isReconnect = hasSubscribedOnce;
          hasSubscribedOnce = true;
          reconnectAttempts = 0;
          clearReconnectTimer();
          if (isReconnect && onReconnect) {
            onReconnect();
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          scheduleReconnect();
        }
      });
  };

  const handleOnline = () => {
    if (!isActive) return;
    reconnectAttempts = 0;
    clearReconnectTimer();
    cleanupCurrentChannel();
    currentChannel = subscribe();
    if (onReconnect) {
      onReconnect();
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('online', handleOnline);
  }

  currentChannel = subscribe();

  return () => {
    isActive = false;
    generation++;
    clearReconnectTimer();
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', handleOnline);
    }
    cleanupCurrentChannel();
  };
}
