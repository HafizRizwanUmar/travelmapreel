import { init, trackEvent as aptabaseTrack } from '@aptabase/web';

let initialized = false;

export function initAnalytics() {
  if (initialized) return;
  const appKey = import.meta.env.VITE_APTABASE_APP_KEY as string | undefined;
  if (appKey && appKey.trim().length > 0) {
    try {
      init(appKey.trim());
      initialized = true;
    } catch {
      // Ignore initialization errors so app never breaks
    }
  }
}

export function trackEvent(
  eventName: string,
  props?: Record<string, string | number | boolean>
) {
  if (!initialized) return;
  try {
    aptabaseTrack(eventName, props);
  } catch {
    // Non-blocking analytics
  }
}

const LOCAL_COUNTER_KEY = 'travelmapreel_videos_created';
const COUNTER_BASE = 'https://abacus.jasoncameron.dev';
const COUNTER_NS = 'travelmapreel';
const COUNTER_KEY = 'videos_created';

export async function getVideosCreatedCount(): Promise<number> {
  const localCount = Number(localStorage.getItem(LOCAL_COUNTER_KEY) || '0') || 0;
  try {
    const res = await fetch(`${COUNTER_BASE}/get/${COUNTER_NS}/${COUNTER_KEY}`, {
      signal: AbortSignal.timeout(4500),
    });
    if (res.ok) {
      const data = await res.json();
      if (typeof data.value === 'number') {
        const best = Math.max(data.value, localCount);
        localStorage.setItem(LOCAL_COUNTER_KEY, String(best));
        return best;
      }
    }
  } catch {
    // Offline fallback
  }
  return localCount;
}

export async function incrementVideosCreatedCount(): Promise<number> {
  const prevLocal = Number(localStorage.getItem(LOCAL_COUNTER_KEY) || '0') || 0;
  const optimistic = prevLocal + 1;
  localStorage.setItem(LOCAL_COUNTER_KEY, String(optimistic));

  try {
    const res = await fetch(`${COUNTER_BASE}/hit/${COUNTER_NS}/${COUNTER_KEY}`, {
      signal: AbortSignal.timeout(4500),
    });
    if (res.ok) {
      const data = await res.json();
      if (typeof data.value === 'number') {
        const best = Math.max(data.value, optimistic);
        localStorage.setItem(LOCAL_COUNTER_KEY, String(best));
        return best;
      }
    }
  } catch {
    // Offline fallback keeps optimistic local count
  }
  return optimistic;
}
