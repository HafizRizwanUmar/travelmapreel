import { LatLng, Place, ResolvedLeg, TripInput } from '../types';

// Neon palette matching the viral satellite timeline aesthetic
export const NEON_PALETTE = [
  '#22E5FF', // electric cyan
  '#FF3DF0', // hot magenta
  '#4BFF6B', // neon lime
  '#FF8A2B', // vivid orange
  '#FFD633', // warm gold
  '#A855F7', // electric purple
  '#34F5C5', // bright mint
  '#FF4D6D', // coral red
];

// Instant offline dictionary + common spelling aliases for super-fast resolution
const KNOWN_PLACES: Record<string, Place> = {
  jhang: { name: 'Jhang', country: 'Pakistan', lat: 31.2781, lng: 72.3317 },
  jheng: { name: 'Jhang', country: 'Pakistan', lat: 31.2781, lng: 72.3317 },
  lahore: { name: 'Lahore', country: 'Pakistan', lat: 31.5204, lng: 74.3587 },
  faisalabad: { name: 'Faisalabad', country: 'Pakistan', lat: 31.4504, lng: 73.135 },
  faisalab: { name: 'Faisalabad', country: 'Pakistan', lat: 31.4504, lng: 73.135 },
  islamabad: { name: 'Islamabad', country: 'Pakistan', lat: 33.6844, lng: 73.0479 },
  islamaad: { name: 'Islamabad', country: 'Pakistan', lat: 33.6844, lng: 73.0479 },
  islaabad: { name: 'Islamabad', country: 'Pakistan', lat: 33.6844, lng: 73.0479 },
  rawalpindi: { name: 'Rawalpindi', country: 'Pakistan', lat: 33.5651, lng: 73.0169 },
  pindi: { name: 'Rawalpindi', country: 'Pakistan', lat: 33.5651, lng: 73.0169 },
  abbottabad: { name: 'Abbottabad', country: 'Pakistan', lat: 34.1688, lng: 73.2215 },
  abbatabad: { name: 'Abbottabad', country: 'Pakistan', lat: 34.1688, lng: 73.2215 },
  karachi: { name: 'Karachi', country: 'Pakistan', lat: 24.8607, lng: 67.0011 },
  multan: { name: 'Multan', country: 'Pakistan', lat: 30.1575, lng: 71.5249 },
  peshawar: { name: 'Peshawar', country: 'Pakistan', lat: 34.0151, lng: 71.5249 },
  murree: { name: 'Murree', country: 'Pakistan', lat: 33.907, lng: 73.3943 },
  hunza: { name: 'Hunza', country: 'Pakistan', lat: 36.3167, lng: 74.65 },
  skardu: { name: 'Skardu', country: 'Pakistan', lat: 35.2971, lng: 75.6333 },
  dubai: { name: 'Dubai', country: 'United Arab Emirates', lat: 25.2048, lng: 55.2708 },
  'abu dhabi': { name: 'Abu Dhabi', country: 'United Arab Emirates', lat: 24.4539, lng: 54.3773 },
  sharjah: { name: 'Sharjah', country: 'United Arab Emirates', lat: 25.3463, lng: 55.4209 },
  bangkok: { name: 'Bangkok', country: 'Thailand', lat: 13.7563, lng: 100.5018 },
  thailand: { name: 'Bangkok', country: 'Thailand', lat: 13.7563, lng: 100.5018 },
  phuket: { name: 'Phuket', country: 'Thailand', lat: 7.8804, lng: 98.3923 },
  pattaya: { name: 'Pattaya', country: 'Thailand', lat: 12.9236, lng: 100.8825 },
  london: { name: 'London', country: 'United Kingdom', lat: 51.5074, lng: -0.1278 },
  paris: { name: 'Paris', country: 'France', lat: 48.8566, lng: 2.3522 },
  istanbul: { name: 'Istanbul', country: 'Turkey', lat: 41.0082, lng: 28.9784 },
  riyadh: { name: 'Riyadh', country: 'Saudi Arabia', lat: 24.7136, lng: 46.6753 },
  jeddah: { name: 'Jeddah', country: 'Saudi Arabia', lat: 21.4858, lng: 39.1925 },
  makkah: { name: 'Makkah', country: 'Saudi Arabia', lat: 21.3891, lng: 39.8579 },
  madinah: { name: 'Madinah', country: 'Saudi Arabia', lat: 24.5247, lng: 39.5692 },
  doha: { name: 'Doha', country: 'Qatar', lat: 25.2854, lng: 51.531 },
  singapore: { name: 'Singapore', country: 'Singapore', lat: 1.3521, lng: 103.8198 },
  'kuala lumpur': { name: 'Kuala Lumpur', country: 'Malaysia', lat: 3.139, lng: 101.6869 },
  tokyo: { name: 'Tokyo', country: 'Japan', lat: 35.6762, lng: 139.6503 },
  'new york': { name: 'New York', country: 'United States', lat: 40.7128, lng: -74.006 },
  toronto: { name: 'Toronto', country: 'Canada', lat: 43.6532, lng: -79.3832 },
  sydney: { name: 'Sydney', country: 'Australia', lat: -33.8688, lng: 151.2093 },
};

const geocodeCache = new Map<string, Place[]>();
const routeCache = new Map<string, LatLng[]>();

export function parseCoordinatesOrMapsUrl(
  input: string
): { lat: number; lng: number } | null {
  const s = input.trim();
  if (!s) return null;

  // Match Google Maps @lat,lng or !3dlat!4dlng or q=lat,lng
  const atMatch = s.match(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    const lat = Number(atMatch[1]);
    const lng = Number(atMatch[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) return { lat, lng };
  }

  const bangMatch = s.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (bangMatch) {
    const lat = Number(bangMatch[1]);
    const lng = Number(bangMatch[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) return { lat, lng };
  }

  // Plain "lat, lng" or "lat lng"
  const pairMatch = s.match(/(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)/);
  if (pairMatch) {
    const lat = Number(pairMatch[1]);
    const lng = Number(pairMatch[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) return { lat, lng };
  }

  return null;
}

export async function searchPlaces(query: string): Promise<Place[]> {
  const clean = query.trim().toLowerCase();
  if (clean.length < 2) return [];

  // Instant matches from known places first
  const merged: Place[] = [];
  const seen = new Set<string>();
  const addUnique = (p: Place) => {
    const k = `${p.name.toLowerCase()}-${(p.country ?? '').toLowerCase()}`;
    if (!seen.has(k)) {
      seen.add(k);
      merged.push(p);
    }
  };

  for (const [key, place] of Object.entries(KNOWN_PLACES)) {
    if (key.includes(clean) || place.name.toLowerCase().includes(clean)) {
      addUnique(place);
    }
  }

  if (geocodeCache.has(clean)) {
    return geocodeCache.get(clean)!;
  }

  // Primary geocoder: Photon (OpenStreetMap)
  try {
    const res = await fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(query.trim())}&limit=5`,
      { signal: AbortSignal.timeout(4500) }
    );
    if (res.ok) {
      const data = await res.json();
      for (const f of data.features ?? []) {
        addUnique({
          name: f.properties?.name || f.properties?.city || query.trim(),
          country: f.properties?.country,
          lat: f.geometry.coordinates[1],
          lng: f.geometry.coordinates[0],
        });
      }
    }
  } catch {
    // Continue to fallback geocoder
  }

  // Secondary fallback geocoder: OpenStreetMap Nominatim (great for smaller towns & villages)
  if (merged.length < 2) {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query.trim())}&limit=5&addressdetails=1`,
        { signal: AbortSignal.timeout(4500) }
      );
      if (res.ok) {
        const items = await res.json();
        for (const item of items ?? []) {
          const shortName =
            item.name ||
            String(item.display_name || query.trim())
              .split(',')[0]
              .trim();
          addUnique({
            name: shortName,
            country: item.address?.country,
            lat: Number(item.lat),
            lng: Number(item.lon),
          });
        }
      }
    } catch {
      // Offline fallback
    }
  }

  const result = merged.slice(0, 6);
  geocodeCache.set(clean, result);
  return result;
}

export async function resolveSinglePlace(name: string): Promise<Place | null> {
  const clean = name.trim().toLowerCase();
  if (!clean) return null;
  if (KNOWN_PLACES[clean]) return KNOWN_PLACES[clean];
  const results = await searchPlaces(name);
  return results[0] ?? null;
}

export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const lat1 = (a[0] * Math.PI) / 180;
  const lat2 = (b[0] * Math.PI) / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function makeFlightArc(from: LatLng, to: LatLng, bendSign = 1, steps = 28): LatLng[] {
  const dist = haversineKm(from, to);
  const bend = Math.min(5.0, Math.max(1.2, dist / 1400)) * bendSign;
  const pts: LatLng[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const lat = from[0] + (to[0] - from[0]) * t + Math.sin(t * Math.PI) * bend;
    const lng = from[1] + (to[1] - from[1]) * t;
    pts.push([lat, lng]);
  }
  return pts;
}

function makeExploreLoop(center: LatLng): LatLng[] {
  // Organic multi-stop city exploration polyline around the city center
  const offsets: LatLng[] = [
    [0.0, 0.0],
    [0.045, -0.025],
    [0.032, 0.035],
    [-0.018, 0.058],
    [-0.052, 0.015],
    [-0.035, -0.048],
    [0.012, -0.055],
    [0.048, -0.01],
    [0.0, 0.0],
  ];
  return offsets.map(([dLat, dLng]) => [center[0] + dLat, center[1] + dLng]);
}

function jitterRoute(points: LatLng[], variant: number): LatLng[] {
  if (variant === 0) return points;
  const sign = variant % 2 === 0 ? 1 : -1;
  const scale = Math.ceil(variant / 2) * 0.018 * sign;
  return points.map(([lat, lng], i) => {
    if (i === 0 || i === points.length - 1) return [lat, lng];
    const wave = Math.sin((i / (points.length - 1)) * Math.PI);
    return [lat + scale * wave * 0.7, lng + scale * wave * 0.5];
  });
}

async function fetchRoadWaypoints(from: LatLng, to: LatLng): Promise<LatLng[]> {
  const key = `${from[0].toFixed(3)},${from[1].toFixed(3)}-${to[0].toFixed(3)},${to[1].toFixed(3)}`;
  if (routeCache.has(key)) return routeCache.get(key)!;

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=simplified&geometries=geojson`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (res.ok) {
      const data = await res.json();
      const coords: [number, number][] | undefined = data.routes?.[0]?.geometry?.coordinates;
      if (coords && coords.length >= 2) {
        // Downsample to at most 28 points for crisp smooth animation
        const step = Math.max(1, Math.floor(coords.length / 26));
        const pts: LatLng[] = [];
        for (let i = 0; i < coords.length; i += step) {
          pts.push([coords[i][1], coords[i][0]]);
        }
        const last = coords[coords.length - 1];
        if (pts[pts.length - 1][0] !== last[1] || pts[pts.length - 1][1] !== last[0]) {
          pts.push([last[1], last[0]]);
        }
        routeCache.set(key, pts);
        return pts;
      }
    }
  } catch {
    // Fallback to gentle organic curve
  }

  // Fallback organic road curve if OSRM is unreachable
  const pts: LatLng[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const wobble = Math.sin(t * Math.PI) * 0.08;
    pts.push([
      from[0] + (to[0] - from[0]) * t + wobble,
      from[1] + (to[1] - from[1]) * t - wobble * 0.4,
    ]);
  }
  routeCache.set(key, pts);
  return pts;
}

function computeCameraForPoints(pts: LatLng[], isExplore: boolean): { lat: number; lng: number; zoom: number } {
  let minLat = 90;
  let maxLat = -90;
  let minLng = 180;
  let maxLng = -180;
  for (const [lat, lng] of pts) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }
  const lat = (minLat + maxLat) / 2;
  const lng = (minLng + maxLng) / 2;
  if (isExplore) {
    return { lat, lng, zoom: 10.6 };
  }
  const spanLat = Math.max(0.15, maxLat - minLat);
  const spanLng = Math.max(0.15, maxLng - minLng);
  const maxSpan = Math.max(spanLat * 0.75, spanLng * 1.15);
  const rawZoom = Math.log2(260 / maxSpan);
  const zoom = Math.max(3.6, Math.min(9.4, rawZoom));
  return { lat, lng, zoom };
}

export async function buildResolvedLegs(
  inputs: TripInput[],
  speed: 'fast' | 'normal' | 'cinematic',
  introFrames: number
): Promise<ResolvedLeg[]> {
  const speedMult = speed === 'fast' ? 0.72 : speed === 'cinematic' ? 1.38 : 1.0;
  const legs: ResolvedLeg[] = [];
  const pairUsage = new Map<string, number>();

  let cursor = introFrames;
  let legIndex = 0;

  for (const item of inputs) {
    const repeats = Math.max(1, Math.min(10, item.repeat || 1));

    if (item.mode === 'explore') {
      const center: LatLng = [item.from.lat, item.from.lng];
      const waypoints = makeExploreLoop(center);
      const dur = Math.round(48 * speedMult);
      legs.push({
        id: legIndex + 1,
        label: item.from.country ? `${item.from.name}, ${item.from.country}` : item.from.name,
        fromName: item.from.name,
        toName: item.from.name,
        color: NEON_PALETTE[legIndex % NEON_PALETTE.length],
        distanceKm: 120,
        isFlight: false,
        isExplore: true,
        waypoints,
        durationFrames: dur,
        startFrame: cursor,
        endFrame: cursor + dur,
        cameraTarget: computeCameraForPoints(waypoints, true),
      });
      cursor += dur;
      legIndex++;
      continue;
    }

    const fromCoord: LatLng = [item.from.lat, item.from.lng];
    const toCoord: LatLng = [item.to.lat, item.to.lng];
    const directDist = haversineKm(fromCoord, toCoord);
    const isFlight = directDist >= 850;
    const distanceKm = Math.max(15, Math.round(isFlight ? directDist * 1.03 : directDist * 1.18));

    let baseForward: LatLng[];
    if (isFlight) {
      baseForward = makeFlightArc(fromCoord, toCoord, 1);
    } else {
      baseForward = await fetchRoadWaypoints(fromCoord, toCoord);
    }

    const stepsToEmit: { from: Place; to: Place; forward: boolean }[] = [];
    for (let r = 0; r < repeats; r++) {
      stepsToEmit.push({ from: item.from, to: item.to, forward: true });
      if (item.roundTrip) {
        stepsToEmit.push({ from: item.to, to: item.from, forward: false });
      }
    }

    for (const step of stepsToEmit) {
      const pairKey = [step.from.name, step.to.name].sort().join('|');
      const count = pairUsage.get(pairKey) ?? 0;
      pairUsage.set(pairKey, count + 1);

      let waypoints: LatLng[];
      if (isFlight) {
        waypoints = step.forward
          ? makeFlightArc(fromCoord, toCoord, 1)
          : makeFlightArc(toCoord, fromCoord, -1);
      } else {
        const directed = step.forward ? baseForward : [...baseForward].reverse();
        waypoints = jitterRoute(directed, count);
      }

      // Snappy duration for repeated trips, cinematic duration for flights
      const baseDur = isFlight ? 36 : repeats > 2 ? 15 : 22;
      const dur = Math.max(10, Math.round(baseDur * speedMult));

      legs.push({
        id: legIndex + 1,
        label: `${step.from.name} → ${step.to.name}`,
        fromName: step.from.name,
        toName: step.to.name,
        color: NEON_PALETTE[legIndex % NEON_PALETTE.length],
        distanceKm,
        isFlight,
        isExplore: false,
        waypoints,
        durationFrames: dur,
        startFrame: cursor,
        endFrame: cursor + dur,
        cameraTarget: computeCameraForPoints(waypoints, false),
      });
      cursor += dur;
      legIndex++;
    }
  }

  return legs;
}

/**
 * Parses natural comma-separated trip text (zero JSON required!) into visual TripInput cards.
 * Example: "jhang to lahore, lahore to jhang 5 times, lahore to dubai, dubai to thailand, explore bangkok"
 */
export async function parsePlainTextTrips(rawText: string): Promise<TripInput[]> {
  const segments = rawText
    .replace(/\bthen\b/gi, ',')
    .replace(/\./g, ',')
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const parsed: TripInput[] = [];

  for (const seg of segments) {
    // Check for repeat count like "5 times" or "x5" or "5x"
    const repeatMatch = seg.match(/(\d+)\s*(?:times|x\b)|(?:x)\s*(\d+)/i);
    const repeat = repeatMatch ? Math.min(10, Math.max(1, Number(repeatMatch[1] || repeatMatch[2]))) : 1;
    const cleaned = seg
      .replace(/do\s+\d+\s*times(?:\s+this)?/gi, '')
      .replace(/\d+\s*(?:times|x\b)/gi, '')
      .replace(/end\s+here/gi, '')
      .trim();

    // Check for local city exploration phrase ("explore bangkok", "travel in bangkok", "travel between bangkok locations")
    const exploreMatch = cleaned.match(
      /(?:explore|travel\s+(?:in|around|between)|bit\s+travel\s+(?:in|between))\s+([a-zA-Z\s]+?)(?:\s+locations|\s+city)?$/i
    );
    if (exploreMatch && !cleaned.toLowerCase().includes(' to ')) {
      const cityName = exploreMatch[1].trim();
      const place = await resolveSinglePlace(cityName);
      if (place) {
        parsed.push({
          id: crypto.randomUUID(),
          mode: 'explore',
          from: place,
          to: place,
          roundTrip: false,
          repeat: 1,
        });
      }
      continue;
    }

    // Standard "A to B" or "A -> B" or "A - B"
    const routeMatch = cleaned.match(/([a-zA-Z\s]+?)\s*(?:\bto\b|->|→|-)\s*([a-zA-Z\s]+)/i);
    if (routeMatch) {
      const fromPlace = await resolveSinglePlace(routeMatch[1].trim());
      const toPlace = await resolveSinglePlace(routeMatch[2].trim());
      if (fromPlace && toPlace) {
        // Collapse consecutive A->B followed by B->A into a clean Round Trip card!
        const prev = parsed[parsed.length - 1];
        if (
          prev &&
          prev.mode === 'route' &&
          !prev.roundTrip &&
          prev.from.name === toPlace.name &&
          prev.to.name === fromPlace.name
        ) {
          prev.roundTrip = true;
          prev.repeat = Math.max(prev.repeat, repeat);
        } else {
          parsed.push({
            id: crypto.randomUUID(),
            mode: 'route',
            from: fromPlace,
            to: toPlace,
            roundTrip: false,
            repeat,
          });
        }
      }
    }
  }

  return parsed;
}

export const DEMO_TRIPS: TripInput[] = [
  {
    id: 'demo-1',
    mode: 'route',
    from: KNOWN_PLACES.jhang,
    to: KNOWN_PLACES.lahore,
    roundTrip: true,
    repeat: 5,
  },
  {
    id: 'demo-2',
    mode: 'route',
    from: KNOWN_PLACES.jhang,
    to: KNOWN_PLACES.lahore,
    roundTrip: false,
    repeat: 1,
  },
  {
    id: 'demo-3',
    mode: 'route',
    from: KNOWN_PLACES.lahore,
    to: KNOWN_PLACES.dubai,
    roundTrip: false,
    repeat: 1,
  },
  {
    id: 'demo-4',
    mode: 'route',
    from: KNOWN_PLACES.dubai,
    to: KNOWN_PLACES.bangkok,
    roundTrip: false,
    repeat: 1,
  },
  {
    id: 'demo-5',
    mode: 'explore',
    from: KNOWN_PLACES.bangkok,
    to: KNOWN_PLACES.bangkok,
    roundTrip: false,
    repeat: 1,
  },
  {
    id: 'demo-6',
    mode: 'route',
    from: KNOWN_PLACES.bangkok,
    to: KNOWN_PLACES.dubai,
    roundTrip: false,
    repeat: 1,
  },
  {
    id: 'demo-7',
    mode: 'route',
    from: KNOWN_PLACES.dubai,
    to: KNOWN_PLACES.lahore,
    roundTrip: false,
    repeat: 1,
  },
  {
    id: 'demo-8',
    mode: 'route',
    from: KNOWN_PLACES.lahore,
    to: KNOWN_PLACES.jhang,
    roundTrip: false,
    repeat: 1,
  },
  {
    id: 'demo-9',
    mode: 'route',
    from: KNOWN_PLACES.jhang,
    to: KNOWN_PLACES.lahore,
    roundTrip: true,
    repeat: 1,
  },
  {
    id: 'demo-10',
    mode: 'route',
    from: KNOWN_PLACES.jhang,
    to: KNOWN_PLACES.islamabad,
    roundTrip: false,
    repeat: 1,
  },
  {
    id: 'demo-11',
    mode: 'explore',
    from: KNOWN_PLACES.islamabad,
    to: KNOWN_PLACES.islamabad,
    roundTrip: false,
    repeat: 1,
  },
  {
    id: 'demo-12',
    mode: 'route',
    from: KNOWN_PLACES.rawalpindi,
    to: KNOWN_PLACES.abbottabad,
    roundTrip: true,
    repeat: 1,
  },
  {
    id: 'demo-13',
    mode: 'route',
    from: KNOWN_PLACES.rawalpindi,
    to: KNOWN_PLACES.jhang,
    roundTrip: false,
    repeat: 1,
  },
  {
    id: 'demo-14',
    mode: 'route',
    from: KNOWN_PLACES.jhang,
    to: KNOWN_PLACES.faisalabad,
    roundTrip: true,
    repeat: 1,
  },
  {
    id: 'demo-15',
    mode: 'route',
    from: KNOWN_PLACES.jhang,
    to: KNOWN_PLACES.lahore,
    roundTrip: true,
    repeat: 1,
  },
  {
    id: 'demo-16',
    mode: 'route',
    from: KNOWN_PLACES.jhang,
    to: KNOWN_PLACES.faisalabad,
    roundTrip: true,
    repeat: 1,
  },
  {
    id: 'demo-17',
    mode: 'route',
    from: KNOWN_PLACES.jhang,
    to: KNOWN_PLACES.lahore,
    roundTrip: false,
    repeat: 1,
  },
];
