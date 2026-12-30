import React, { useEffect, useRef, useState } from 'react';
import { MapPin, Loader2, PlusCircle, LocateFixed, Check, X } from 'lucide-react';
import { Place } from '../types';
import { parseCoordinatesOrMapsUrl, searchPlaces } from '../services/geoService';
import { trackEvent } from '../services/analytics';

interface CityAutocompleteProps {
  label: string;
  placeholder: string;
  value: Place | null;
  onChange: (place: Place | null) => void;
}

export const CityAutocomplete: React.FC<CityAutocompleteProps> = ({
  label,
  placeholder,
  value,
  onChange,
}) => {
  const [query, setQuery] = useState(value?.name ?? '');
  const [results, setResults] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  // Manual custom city/place creator when a city doesn't appear in search
  const [manualOpen, setManualOpen] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualCoordInput, setManualCoordInput] = useState('');
  const [locating, setLocating] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQuery(value?.name ?? '');
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setManualOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      const found = await searchPlaces(query);
      if (!cancelled) {
        setResults(found);
        setLoading(false);
      }
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, open]);

  const parsedCoords = parseCoordinatesOrMapsUrl(manualCoordInput);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setManualCoordInput(
          `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`
        );
        setLocating(false);
      },
      () => {
        setLocating(false);
      },
      { timeout: 6000 }
    );
  };

  const handleSaveManual = () => {
    const name = manualName.trim() || query.trim();
    if (!name || !parsedCoords) return;
    const customPlace: Place = {
      name,
      country: 'Custom',
      lat: parsedCoords.lat,
      lng: parsedCoords.lng,
    };
    onChange(customPlace);
    setQuery(name);
    setManualOpen(false);
    setOpen(false);
    setManualCoordInput('');
    trackEvent('custom_city_added', {
      source: manualCoordInput.includes('http') ? 'gmaps_url' : 'manual_coords',
    });
  };

  const showDropdown = open && !manualOpen && query.trim().length >= 2;

  return (
    <div ref={containerRef} className="relative flex-1 min-w-0">
      <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
        {label}
      </label>
      <div className="relative">
        <MapPin className="w-4 h-4 text-emerald-400/80 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setManualOpen(false);
            if (value && e.target.value !== value.name) {
              onChange(null);
            }
          }}
          className="w-full bg-white/[0.06] border border-white/10 focus:border-emerald-400/70 focus:bg-white/[0.09] rounded-xl pl-9 pr-8 py-2.5 text-sm text-white placeholder:text-zinc-500 outline-none transition"
        />
        {loading && (
          <Loader2 className="w-4 h-4 text-zinc-400 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
        )}
      </div>

      {/* Autocomplete dropdown + Always-available "Add manually" fallback */}
      {showDropdown && (
        <div className="absolute z-40 mt-1.5 w-full bg-[#121915] border border-white/15 rounded-xl shadow-2xl overflow-hidden backdrop-blur-xl">
          {results.map((place, idx) => (
            <button
              key={`${place.name}-${place.lat}-${idx}`}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(place);
                setQuery(place.name);
                setOpen(false);
              }}
              className="w-full text-left px-3.5 py-2.5 hover:bg-emerald-400/15 flex items-center justify-between gap-2 transition border-b border-white/5"
            >
              <span className="text-sm font-medium text-white truncate">{place.name}</span>
              {place.country && (
                <span className="text-xs text-zinc-400 shrink-0">{place.country}</span>
              )}
            </button>
          ))}

          {!loading && results.length === 0 && (
            <div className="px-3.5 py-2.5 text-xs text-zinc-400 border-b border-white/5">
              No matching city found for &ldquo;{query.trim()}&rdquo;.
            </div>
          )}

          {/* Manual custom place button */}
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              setManualName(query.trim());
              setManualOpen(true);
            }}
            className="w-full text-left px-3.5 py-2.5 bg-emerald-400/[0.08] hover:bg-emerald-400/20 text-emerald-300 text-xs font-semibold flex items-center gap-2 transition cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              Can&apos;t find it? Add &ldquo;{query.trim()}&rdquo; manually
            </span>
          </button>
        </div>
      )}

      {/* Inline Custom Place Popover */}
      {manualOpen && (
        <div className="absolute z-50 mt-1.5 w-full min-w-[260px] bg-[#121915] border border-emerald-400/40 rounded-xl shadow-2xl p-3.5 flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-300">Add Custom City / Place</span>
            <button
              type="button"
              onClick={() => setManualOpen(false)}
              className="text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <input
            type="text"
            value={manualName}
            onChange={(e) => setManualName(e.target.value)}
            placeholder="Place name (e.g. My Village)"
            className="w-full bg-black/40 border border-white/10 rounded-lg px-2.5 py-2 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-emerald-400/60"
          />

          <div className="flex flex-col gap-1">
            <input
              type="text"
              value={manualCoordInput}
              onChange={(e) => setManualCoordInput(e.target.value)}
              placeholder="Paste Lat, Lng (31.27, 72.33) or Google Maps link"
              className="w-full bg-black/40 border border-white/10 rounded-lg px-2.5 py-2 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-emerald-400/60"
            />
            <div className="flex items-center justify-between text-[10px] text-zinc-400">
              {parsedCoords ? (
                <span className="text-emerald-400 flex items-center gap-1">
                  <Check className="w-3 h-3" />
                  {parsedCoords.lat.toFixed(4)}, {parsedCoords.lng.toFixed(4)}
                </span>
              ) : (
                <span>Right-click any spot on Google Maps → copy coords</span>
              )}
              <button
                type="button"
                onClick={handleUseMyLocation}
                className="text-cyan-300 hover:text-cyan-200 flex items-center gap-1 shrink-0 ml-2 cursor-pointer"
              >
                <LocateFixed className="w-3 h-3" />
                {locating ? 'Locating...' : 'My GPS'}
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={!manualName.trim() || !parsedCoords}
            onClick={handleSaveManual}
            className="w-full py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-zinc-950 font-bold text-xs transition disabled:opacity-40 cursor-pointer"
          >
            Use Custom Place
          </button>
        </div>
      )}
    </div>
  );
};
