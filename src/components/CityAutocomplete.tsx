import React, { useEffect, useRef, useState } from 'react';
import { MapPin, Loader2 } from 'lucide-react';
import { Place } from '../types';
import { searchPlaces } from '../services/geoService';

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
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQuery(value?.name ?? '');
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setResults([]);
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

      {open && results.length > 0 && (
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
              className="w-full text-left px-3.5 py-2.5 hover:bg-emerald-400/15 flex items-center justify-between gap-2 transition border-b border-white/5 last:border-none"
            >
              <span className="text-sm font-medium text-white truncate">{place.name}</span>
              {place.country && (
                <span className="text-xs text-zinc-400 shrink-0">{place.country}</span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
