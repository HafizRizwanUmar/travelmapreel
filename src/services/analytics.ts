import { init, trackEvent as aptabaseTrack } from '@aptabase/web';

const APTABASE_APP_KEY = 'A-US-4619385257';

let initialized = false;

export function initAnalytics() {
  if (initialized) return;
  try {
    init(APTABASE_APP_KEY);
    initialized = true;
  } catch {
    // Non-blocking analytics
  }
}

export function trackReelDownloaded(props: {
  trip_count: number;
  total_km: number;
  format: string;
  total_reels_count: number;
}) {
  if (!initialized) initAnalytics();
  try {
    aptabaseTrack('reel_downloaded', props);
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
