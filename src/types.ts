export type LatLng = [number, number];

export interface Place {
  name: string;
  country?: string;
  lat: number;
  lng: number;
}

export interface TripInput {
  id: string;
  mode: 'route' | 'explore';
  from: Place;
  to: Place;
  roundTrip: boolean;
  repeat: number; // 1..10
}

export interface ResolvedLeg {
  id: number;
  label: string;
  fromName: string;
  toName: string;
  color: string;
  distanceKm: number;
  isFlight: boolean;
  isExplore: boolean;
  waypoints: LatLng[];
  durationFrames: number;
  startFrame: number;
  endFrame: number;
  cameraTarget: {
    lat: number;
    lng: number;
    zoom: number;
  };
}

export interface ReelSettings {
  introTopText: string;
  year: string;
  headerPrefix: string;
  speed: 'fast' | 'normal' | 'cinematic';
  showIntro: boolean;
  showOutro: boolean;
}
