import React, { useEffect, useState } from 'react';
import {
  Plus,
  ArrowRight,
  ArrowLeftRight,
  Compass,
  Trash2,
  ChevronUp,
  ChevronDown,
  Wand2,
  Music,
  Sparkles,
  Plane,
  Car,
  RotateCcw,
  ShieldCheck,
  Film,
  Star,
  X,
} from 'lucide-react';
import { Place, ReelSettings, ResolvedLeg, TripInput } from './types';
import {
  buildResolvedLegs,
  DEMO_TRIPS,
  haversineKm,
  NEON_PALETTE,
  parsePlainTextTrips,
} from './services/geoService';
import {
  getVideosCreatedCount,
  incrementVideosCreatedCount,
  initAnalytics,
  trackReelDownloaded,
} from './services/analytics';
import { CityAutocomplete } from './components/CityAutocomplete';
import { ReelPreview } from './components/ReelPreview';

export default function App() {
  const [trips, setTrips] = useState<TripInput[]>(DEMO_TRIPS);
  const [resolvedLegs, setResolvedLegs] = useState<ResolvedLeg[]>([]);
  const [loadingRoutes, setLoadingRoutes] = useState(false);

  // Visual "Add a Trip" form state (zero JSON!)
  const [mode, setMode] = useState<'route' | 'explore'>('route');
  const [fromPlace, setFromPlace] = useState<Place | null>(
    DEMO_TRIPS[DEMO_TRIPS.length - 1]?.to ?? null
  );
  const [toPlace, setToPlace] = useState<Place | null>(null);
  const [roundTrip, setRoundTrip] = useState(false);
  const [repeat, setRepeat] = useState(1);

  // Optional Quick-Paste plain text modal/drawer
  const [showQuickPaste, setShowQuickPaste] = useState(false);
  const [quickText, setQuickText] = useState('');
  const [parsingText, setParsingText] = useState(false);

  // Customization settings
  const [settings, setSettings] = useState<ReelSettings>({
    introTopText: 'my year in',
    year: '2026',
    headerPrefix: 'my travels,',
    speed: 'normal',
    showIntro: true,
    showOutro: true,
  });
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [videosCreated, setVideosCreated] = useState<number | null>(null);
  const [showRateModal, setShowRateModal] = useState(false);

  // Initialize Aptabase & load global reels-downloaded counter
  useEffect(() => {
    initAnalytics();
    getVideosCreatedCount().then((count) => setVideosCreated(count));
  }, []);

  const introFrames = settings.showIntro ? 65 : 0;
  const outroFrames = settings.showOutro ? 90 : 0;

  // Rebuild real road/flight geometry whenever trips or speed change
  useEffect(() => {
    let cancelled = false;
    setLoadingRoutes(true);
    buildResolvedLegs(trips, settings.speed, introFrames).then((legs) => {
      if (!cancelled) {
        setResolvedLegs(legs);
        setLoadingRoutes(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [trips, settings.speed, introFrames]);

  const handleAddTrip = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromPlace) return;
    if (mode === 'route' && !toPlace) return;

    const newTrip: TripInput = {
      id: crypto.randomUUID(),
      mode,
      from: fromPlace,
      to: mode === 'explore' ? fromPlace : toPlace!,
      roundTrip: mode === 'explore' ? false : roundTrip,
      repeat: mode === 'explore' ? 1 : repeat,
    };

    setTrips((prev) => [...prev, newTrip]);

    // Smart auto-chain: set next "From" city to where this trip ended!
    const nextOrigin = newTrip.roundTrip ? newTrip.from : newTrip.to;
    setFromPlace(nextOrigin);
    setToPlace(null);
    setRoundTrip(false);
    setRepeat(1);
  };

  const handleQuickPaste = async () => {
    if (!quickText.trim()) return;
    setParsingText(true);
    try {
      const parsed = await parsePlainTextTrips(quickText);
      if (parsed.length > 0) {
        setTrips(parsed);
        const last = parsed[parsed.length - 1];
        setFromPlace(last.roundTrip ? last.from : last.to);
        setQuickText('');
        setShowQuickPaste(false);
      }
    } finally {
      setParsingText(false);
    }
  };

  const moveTrip = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= trips.length) return;
    setTrips((prev) => {
      const copy = [...prev];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return copy;
    });
  };

  const removeTrip = (id: string) => {
    setTrips((prev) => prev.filter((t) => t.id !== id));
  };

  const totalKm = resolvedLegs.reduce((sum, l) => sum + l.distanceKm, 0);

  return (
    <div className="min-h-screen bg-[#090d0b] text-white">
      {/* Subtle ambient background glow */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-40 left-1/4 w-[500px] h-[500px] rounded-full bg-emerald-500/10 blur-[130px]" />
        <div className="absolute bottom-0 right-1/4 w-[420px] h-[420px] rounded-full bg-cyan-500/10 blur-[130px]" />
      </div>

      {/* Responsive Sticky Glass Navigation */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#090d0b]/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
          {/* Brand + Live Counter */}
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/logo.png"
              alt="travelmapreel logo"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl shadow-lg shadow-emerald-500/15 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-black text-sm sm:text-base tracking-tight leading-none whitespace-nowrap">
                  travelmap<span className="text-emerald-400">reel</span>
                </h1>
                {videosCreated !== null && (
                  <span
                    className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-400/10 border border-emerald-400/25 text-[11px] font-semibold text-emerald-300 tabular-nums whitespace-nowrap"
                    title="Total travel reels downloaded"
                  >
                    <Film className="w-3 h-3 shrink-0" />
                    <span>{videosCreated.toLocaleString()}</span>
                    <span className="hidden md:inline">
                      {videosCreated === 1 ? 'reel' : 'reels'}
                    </span>
                  </span>
                )}
              </div>
              <p className="hidden lg:block text-[11px] text-zinc-400 mt-0.5 truncate">
                Open-source satellite travel timeline video studio
              </p>
            </div>
          </div>

          {/* Right Action Controls (never wrap onto 2 lines) */}
          <nav className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowQuickPaste((s) => !s)}
              className={`px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                showQuickPaste
                  ? 'bg-amber-400/15 border-amber-300/40 text-amber-200'
                  : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/10 text-zinc-200'
              }`}
              title="Paste comma-separated trips"
            >
              <Wand2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="sm:hidden">Paste</span>
              <span className="hidden sm:inline">Paste Trips</span>
            </button>

            <button
              type="button"
              onClick={() => setTrips(DEMO_TRIPS)}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-zinc-300 flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              title="Load demo trips"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>Demo</span>
            </button>

            <a
              href="https://github.com/HafizRizwanUmar/travelmapreel"
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-xs font-medium text-zinc-200 flex items-center gap-1.5 transition whitespace-nowrap"
              title="Star travelmapreel on GitHub"
            >
              <Star className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="hidden sm:inline">GitHub</span>
            </a>
          </nav>
        </div>
      </header>

      {/* Main Studio Grid */}
      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col gap-5">
        {/* Privacy-First Hero Pitch Banner */}
        <section className="relative overflow-hidden rounded-2xl border border-emerald-400/20 bg-gradient-to-r from-emerald-500/[0.09] via-cyan-500/[0.06] to-white/[0.03] px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-400/15 border border-emerald-400/30 flex items-center justify-center shrink-0 mt-0.5">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white leading-snug">
                Uploading your Google Maps Timeline JSON to AI is scary.{' '}
                <span className="text-emerald-300">Don&apos;t do it—try this instead.</span>
              </h2>
              <p className="text-xs text-zinc-300/90 mt-0.5 leading-relaxed max-w-3xl">
                Your location history exposes your home address, daily routine, and private timestamps.
                Here, you only add the trips you actually want to share—rendered 100% locally in your browser with zero uploads.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-12 md:pl-0">
            {videosCreated !== null && (
              <span className="sm:hidden inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-400/15 border border-emerald-400/30 text-emerald-300 tabular-nums">
                <Film className="w-3 h-3" />
                {videosCreated.toLocaleString()} {videosCreated === 1 ? 'reel' : 'reels'}
              </span>
            )}
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-black/40 border border-white/10 text-emerald-300">
              No JSON Upload
            </span>
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-black/40 border border-white/10 text-cyan-300">
              100% In-Browser
            </span>
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-black/40 border border-white/10 text-zinc-200">
              Zero Tracking
            </span>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Visual Trip Builder */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          {/* Optional Quick-Paste Plain Text Drawer */}
          {showQuickPaste && (
            <div className="bg-amber-400/[0.07] border border-amber-300/25 rounded-2xl p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-amber-200">
                  <Wand2 className="w-4 h-4" />
                  Paste your trips in plain words (comma separated)
                </div>
                <button
                  type="button"
                  onClick={() => setShowQuickPaste(false)}
                  className="text-xs text-zinc-400 hover:text-white"
                >
                  Close
                </button>
              </div>
              <textarea
                rows={3}
                value={quickText}
                onChange={(e) => setQuickText(e.target.value)}
                placeholder="Example: jhang to lahore, lahore to jhang 5 times, lahore to dubai, dubai to thailand, explore bangkok, thailand to dubai, dubai to lahore"
                className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-amber-300/60"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={parsingText || !quickText.trim()}
                  onClick={handleQuickPaste}
                  className="px-4 py-2 rounded-xl bg-amber-300 hover:bg-amber-200 text-zinc-950 font-bold text-xs flex items-center gap-1.5 transition disabled:opacity-40 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {parsingText ? 'Building Trips...' : 'Convert to Trip Cards'}
                </button>
              </div>
            </div>
          )}

          {/* ADD A TRIP CARD */}
          <form
            onSubmit={handleAddTrip}
            className="bg-white/[0.04] border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-col gap-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-400" />
                Add a Trip
              </h2>

              {/* Mode toggle: City-to-City vs Explore around City */}
              <div className="inline-flex bg-black/40 p-1 rounded-xl border border-white/10">
                <button
                  type="button"
                  onClick={() => setMode('route')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    mode === 'route'
                      ? 'bg-emerald-400 text-zinc-950'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  City to City
                </button>
                <button
                  type="button"
                  onClick={() => setMode('explore')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition cursor-pointer ${
                    mode === 'explore'
                      ? 'bg-emerald-400 text-zinc-950'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5" />
                  Explore City
                </button>
              </div>
            </div>

            {/* City Pickers */}
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
              <CityAutocomplete
                label={mode === 'explore' ? 'City to Explore' : 'From'}
                placeholder="e.g. Jhang, Lahore, Dubai..."
                value={fromPlace}
                onChange={setFromPlace}
              />

              {mode === 'route' && (
                <>
                  <div className="hidden sm:flex pb-3 text-zinc-500">
                    {roundTrip ? (
                      <ArrowLeftRight className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <ArrowRight className="w-4 h-4" />
                    )}
                  </div>
                  <CityAutocomplete
                    label="To"
                    placeholder="e.g. Lahore, Bangkok, London..."
                    value={toPlace}
                    onChange={setToPlace}
                  />
                </>
              )}
            </div>

            {/* Options row: Round Trip + Repeat + Add Button */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {mode === 'route' ? (
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setRoundTrip((r) => !r)}
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                      roundTrip
                        ? 'bg-emerald-400/15 border-emerald-400/50 text-emerald-300'
                        : 'bg-white/[0.04] border-white/10 text-zinc-300 hover:bg-white/[0.08]'
                    }`}
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    Round Trip
                  </button>

                  <div className="flex items-center gap-1.5 bg-white/[0.04] border border-white/10 rounded-xl px-2.5 py-1.5">
                    <span className="text-xs text-zinc-400 mr-1">Repeat:</span>
                    <button
                      type="button"
                      onClick={() => setRepeat((r) => Math.max(1, r - 1))}
                      className="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
                    >
                      -
                    </button>
                    <span className="w-7 text-center text-xs font-bold tabular-nums">
                      {repeat}×
                    </span>
                    <button
                      type="button"
                      onClick={() => setRepeat((r) => Math.min(10, r + 1))}
                      className="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-zinc-400">
                  Zooms closely into the city and animates local travel around it.
                </p>
              )}

              <button
                type="submit"
                disabled={!fromPlace || (mode === 'route' && !toPlace)}
                className="px-5 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-zinc-950 font-bold text-sm flex items-center gap-1.5 transition disabled:opacity-40 cursor-pointer ml-auto"
              >
                <Plus className="w-4 h-4" />
                Add Trip
              </button>
            </div>
          </form>

          {/* YOUR TRIPS LIST */}
          <div className="bg-white/[0.04] border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white">
                  {loadingRoutes && resolvedLegs.length === 0
                    ? 'Your Timeline (mapping routes...)'
                    : `Your Timeline (${resolvedLegs.length} ${resolvedLegs.length === 1 ? 'trip' : 'trips'} • ${totalKm.toLocaleString()} km)`}
                </h3>
                <p className="text-xs text-zinc-400">
                  Trips play in this exact order. Reorder or remove anytime.
                </p>
              </div>
              {trips.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setTrips([]);
                    setFromPlace(null);
                    setToPlace(null);
                  }}
                  className="text-xs text-rose-400 hover:text-rose-300 font-medium cursor-pointer whitespace-nowrap shrink-0"
                >
                  Clear All
                </button>
              )}
            </div>

            {trips.length === 0 ? (
              <div className="py-10 text-center text-xs text-zinc-500 border border-dashed border-white/10 rounded-xl">
                No trips yet. Add your first trip above or click &ldquo;Paste Trips Text&rdquo;.
              </div>
            ) : (
              <div className="flex flex-col gap-2 max-h-[360px] overflow-y-auto pr-1">
                {trips.map((t, idx) => {
                  const accent = NEON_PALETTE[idx % NEON_PALETTE.length];
                  const isFlight =
                    t.mode === 'route' &&
                    haversineKm([t.from.lat, t.from.lng], [t.to.lat, t.to.lng]) >= 850;
                  return (
                    <div
                      key={t.id}
                      className="group flex items-center gap-3 bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.08] rounded-xl px-3 py-2.5 transition"
                    >
                      <div
                        className="w-2.5 h-8 rounded-full shrink-0"
                        style={{ backgroundColor: accent }}
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          {t.mode === 'explore' ? (
                            <span className="text-sm font-semibold text-white flex items-center gap-1.5">
                              <Compass className="w-3.5 h-3.5 text-cyan-300" />
                              Explore {t.from.name}
                            </span>
                          ) : (
                            <span className="text-sm font-semibold text-white flex items-center gap-1.5">
                              {isFlight ? (
                                <Plane className="w-3.5 h-3.5 text-amber-300" />
                              ) : (
                                <Car className="w-3.5 h-3.5 text-emerald-300" />
                              )}
                              {t.from.name}
                              <span className="text-zinc-400">
                                {t.roundTrip ? '↔' : '→'}
                              </span>
                              {t.to.name}
                            </span>
                          )}

                          {t.roundTrip && (
                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-400/15 text-emerald-300">
                              Round Trip
                            </span>
                          )}
                          {t.repeat > 1 && (
                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-cyan-400/15 text-cyan-300">
                              {t.repeat}×
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 opacity-75 group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={() => moveTrip(idx, -1)}
                          disabled={idx === 0}
                          className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white disabled:opacity-25 cursor-pointer"
                          title="Move up"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveTrip(idx, 1)}
                          disabled={idx === trips.length - 1}
                          className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white disabled:opacity-25 cursor-pointer"
                          title="Move down"
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeTrip(t.id)}
                          className="p-1.5 rounded-lg hover:bg-rose-500/20 text-zinc-400 hover:text-rose-400 cursor-pointer"
                          title="Delete trip"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* STYLE & MUSIC BAR */}
          <div className="bg-white/[0.04] border border-white/10 rounded-2xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                Year / Title
              </label>
              <input
                type="text"
                value={settings.year}
                maxLength={12}
                onChange={(e) => setSettings((s) => ({ ...s, year: e.target.value }))}
                className="w-full bg-white/[0.06] border border-white/10 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-emerald-400/70"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                Reel Speed
              </label>
              <div className="grid grid-cols-3 bg-black/40 p-1 rounded-xl border border-white/10">
                {(['fast', 'normal', 'cinematic'] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setSettings((s) => ({ ...s, speed: sp }))}
                    className={`py-1.5 rounded-lg text-[11px] font-semibold capitalize transition cursor-pointer ${
                      settings.speed === sp
                        ? 'bg-emerald-400 text-zinc-950'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {sp}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                Background Music
              </label>
              <div className="flex items-center gap-1.5">
                <label className="flex-1 min-w-0 bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 rounded-xl px-3 py-2 text-xs text-zinc-200 flex items-center gap-2 cursor-pointer transition">
                  <Music className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate">
                    {audioFile ? audioFile.name : 'Upload MP3 / WAV'}
                  </span>
                  <input
                    type="file"
                    accept="audio/mpeg,audio/wav,audio/mp4,audio/ogg,audio/aac,audio/*"
                    className="hidden"
                    onChange={(e) => {
                      const picked = e.target.files?.[0] ?? null;
                      setAudioFile(picked);
                      // Allow re-selecting the same file later
                      e.target.value = '';
                    }}
                  />
                </label>
                {audioFile && (
                  <button
                    type="button"
                    onClick={() => setAudioFile(null)}
                    className="p-2 rounded-xl bg-white/[0.06] hover:bg-rose-500/20 border border-white/10 text-zinc-400 hover:text-rose-300 transition cursor-pointer shrink-0"
                    title="Remove audio"
                    aria-label="Remove audio"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Live 9:16 Reel Preview & Download */}
        <div className="lg:col-span-5 lg:sticky lg:top-6 flex justify-center">
          <ReelPreview
            legs={resolvedLegs}
            settings={settings}
            introFrames={introFrames}
            outroFrames={outroFrames}
            loadingRoutes={loadingRoutes}
            audioFile={audioFile}
            onVideoExported={async ({ tripCount, totalKm: km, format }) => {
              const updated = await incrementVideosCreatedCount();
              setVideosCreated(updated);
              trackReelDownloaded({
                trip_count: tripCount,
                total_km: km,
                format,
                total_reels_count: updated,
              });
              setShowRateModal(true);
            }}
          />
        </div>
        </div>
      </main>

      {/* Post-Export GitHub Star / Rating Modal (shown ONLY after a reel is exported) */}
      {showRateModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="relative w-full max-w-md rounded-2xl bg-[#101813] border border-emerald-400/30 shadow-2xl p-6 text-center flex flex-col items-center gap-4">
            <button
              type="button"
              onClick={() => setShowRateModal(false)}
              className="absolute top-3.5 right-3.5 p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-amber-400/15 border border-amber-300/30 flex items-center justify-center">
              <Star className="w-6 h-6 text-amber-300 fill-amber-300" />
            </div>

            <div>
              <h3 className="text-lg font-bold text-white">Your travel reel is downloaded!</h3>
              <p className="text-xs sm:text-sm text-zinc-300 mt-1.5 leading-relaxed">
                <span className="font-semibold text-white">travelmapreel</span> is 100% free,
                private, and open source. If it saved you time, would you rate us with a star on
                GitHub?
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 w-full pt-1">
              <a
                href="https://github.com/HafizRizwanUmar/travelmapreel"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setShowRateModal(false)}
                className="flex-1 py-2.5 px-4 rounded-xl bg-amber-300 hover:bg-amber-200 text-zinc-950 font-bold text-sm flex items-center justify-center gap-2 transition"
              >
                <Star className="w-4 h-4 fill-zinc-950" />
                Rate on GitHub
              </a>
              <button
                type="button"
                onClick={() => setShowRateModal(false)}
                className="py-2.5 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-300 text-sm font-medium transition cursor-pointer"
              >
                Maybe later
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
