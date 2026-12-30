import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Download,
  Loader2,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import { ReelSettings, ResolvedLeg } from '../types';
import {
  buildCameraKeyframes,
  CANVAS_H,
  CANVAS_W,
  FPS,
  preloadTilesForTimeline,
  renderFrameToCanvas,
} from '../engine/canvasRenderer';

interface ReelPreviewProps {
  legs: ResolvedLeg[];
  settings: ReelSettings;
  introFrames: number;
  outroFrames: number;
  loadingRoutes: boolean;
  audioFile: File | null;
  onVideoExported?: (info: { tripCount: number; totalKm: number; format: string }) => void;
}

export const ReelPreview: React.FC<ReelPreviewProps> = ({
  legs,
  settings,
  introFrames,
  outroFrames,
  loadingRoutes,
  audioFile,
  onVideoExported,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportDone, setExportDone] = useState(false);

  const totalFrames = useMemo(() => {
    if (legs.length === 0) return 90;
    return legs[legs.length - 1].endFrame + outroFrames;
  }, [legs, outroFrames]);

  const keyframes = useMemo(
    () => buildCameraKeyframes(legs, introFrames, outroFrames),
    [legs, introFrames, outroFrames]
  );

  // Clamp frame if trips shorten
  useEffect(() => {
    setFrame((f) => Math.min(f, Math.max(0, totalFrames - 1)));
  }, [totalFrames]);

  // Render current frame to canvas
  const drawCurrent = (f: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderFrameToCanvas(
      ctx,
      f,
      legs,
      keyframes,
      settings,
      introFrames,
      outroFrames,
      () => {
        // Redraw cleanly once newly fetched satellite tiles arrive
        if (!playing && !exporting) {
          renderFrameToCanvas(ctx, f, legs, keyframes, settings, introFrames, outroFrames);
        }
      }
    );
  };

  useEffect(() => {
    drawCurrent(frame);
  }, [frame, legs, keyframes, settings, introFrames, outroFrames]);

  // 30fps live playback loop
  useEffect(() => {
    if (!playing || exporting || legs.length === 0) return;
    let rafId = 0;
    let lastTime = performance.now();
    const frameInterval = 1000 / FPS;

    const tick = (now: number) => {
      if (now - lastTime >= frameInterval) {
        const steps = Math.max(1, Math.floor((now - lastTime) / frameInterval));
        lastTime = now;
        setFrame((prev) => {
          const next = prev + steps;
          return next >= totalFrames ? 0 : next;
        });
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, exporting, totalFrames, legs.length]);

  // 1-Click Browser Video Export (100% client-side, $0 server cost)
  const handleExport = async () => {
    const canvas = canvasRef.current;
    if (!canvas || legs.length === 0 || exporting) return;

    setExporting(true);
    setExportDone(false);
    setExportProgress(2);
    setPlaying(false);

    try {
      // 1. Preload all satellite tiles along the camera path for crisp frames
      await preloadTilesForTimeline(keyframes, totalFrames);
      setExportProgress(12);

      const stream = canvas.captureStream(FPS);

      // Mix user-uploaded audio if provided
      let audioCtx: AudioContext | null = null;
      let audioSource: AudioBufferSourceNode | null = null;
      if (audioFile) {
        try {
          audioCtx = new AudioContext();
          const arrayBuf = await audioFile.arrayBuffer();
          const audioBuf = await audioCtx.decodeAudioData(arrayBuf);
          const dest = audioCtx.createMediaStreamDestination();
          audioSource = audioCtx.createBufferSource();
          audioSource.buffer = audioBuf;
          audioSource.loop = true;
          audioSource.connect(dest);
          dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
        } catch {
          // Ignore malformed audio file and export silent video
        }
      }

      const mimeCandidates = [
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8',
        'video/webm',
      ];
      const mimeType =
        mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? 'video/webm';
      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';

      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 8_000_000,
      });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      const stopped = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });

      recorder.start();
      audioSource?.start(0);

      const ctx = canvas.getContext('2d')!;
      const frameMs = 1000 / FPS;

      for (let f = 0; f < totalFrames; f++) {
        const start = performance.now();
        renderFrameToCanvas(ctx, f, legs, keyframes, settings, introFrames, outroFrames);
        setFrame(f);
        setExportProgress(12 + Math.round((f / totalFrames) * 86));
        const elapsed = performance.now() - start;
        const wait = Math.max(0, frameMs - elapsed);
        await new Promise((r) => setTimeout(r, wait));
      }

      recorder.stop();
      audioSource?.stop();
      await stopped;
      audioCtx?.close();

      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `my-travels-${settings.year || '2026'}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);

      setExportProgress(100);
      setExportDone(true);
      const exportedKm = legs.reduce((s, l) => s + l.distanceKm, 0);
      onVideoExported?.({
        tripCount: legs.length,
        totalKm: exportedKm,
        format: ext,
      });
      setTimeout(() => setExportDone(false), 4000);
    } finally {
      setExporting(false);
    }
  };

  const durationSec = (totalFrames / FPS).toFixed(1);
  const currentSec = (frame / FPS).toFixed(1);

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      {/* 9:16 Phone / Reel Frame */}
      <div className="relative w-full max-w-[360px] aspect-[9/16] rounded-[30px] overflow-hidden border-[3px] border-white/15 bg-[#0e1410] shadow-[0_24px_80px_rgba(0,0,0,0.75)]">
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          className="w-full h-full block"
        />

        {loadingRoutes && (
          <div className="absolute inset-0 bg-black/55 backdrop-blur-sm flex flex-col items-center justify-center gap-2.5 text-sm text-white">
            <Loader2 className="w-6 h-6 text-emerald-400 animate-spin" />
            <span>Mapping real routes...</span>
          </div>
        )}

        {legs.length === 0 && !loadingRoutes && (
          <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center p-6 text-center gap-2">
            <Sparkles className="w-8 h-8 text-emerald-400" />
            <p className="text-base font-semibold text-white">Add your first trip</p>
            <p className="text-xs text-zinc-400">
              Pick a From &amp; To city on the left to watch your satellite travel reel come alive.
            </p>
          </div>
        )}

        {exporting && (
          <div className="absolute inset-0 bg-black/65 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center gap-3">
            <Loader2 className="w-8 h-8 text-emerald-400 animate-spin" />
            <div className="text-sm font-semibold text-white">
              Rendering 1080×1920 Reel… {exportProgress}%
            </div>
            <div className="w-48 h-2 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full bg-emerald-400 transition-all duration-150"
                style={{ width: `${exportProgress}%` }}
              />
            </div>
            <p className="text-[11px] text-zinc-400">
              Keep this tab open for a few seconds while your video saves.
            </p>
          </div>
        )}
      </div>

      {/* Playback Controls + Scrubber */}
      <div className="w-full max-w-[360px] bg-white/[0.04] border border-white/10 rounded-2xl p-3 flex flex-col gap-2.5">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={legs.length === 0 || exporting}
            onClick={() => setPlaying((p) => !p)}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition disabled:opacity-40"
            title={playing ? 'Pause' : 'Play'}
          >
            {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>

          <button
            type="button"
            disabled={legs.length === 0 || exporting}
            onClick={() => {
              setFrame(0);
              setPlaying(true);
            }}
            className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/15 flex items-center justify-center text-zinc-300 transition disabled:opacity-40"
            title="Restart"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <input
            type="range"
            min={0}
            max={Math.max(0, totalFrames - 1)}
            value={frame}
            disabled={legs.length === 0 || exporting}
            onChange={(e) => {
              setPlaying(false);
              setFrame(Number(e.target.value));
            }}
            className="flex-1 accent-emerald-400 cursor-pointer"
          />

          <span className="text-[11px] font-mono text-zinc-400 tabular-nums shrink-0">
            {currentSec}s / {durationSec}s
          </span>
        </div>

        <button
          type="button"
          disabled={legs.length === 0 || exporting || loadingRoutes}
          onClick={handleExport}
          className="w-full py-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-zinc-950 font-bold text-sm flex items-center justify-center gap-2 transition shadow-lg shadow-emerald-500/20 disabled:opacity-40 cursor-pointer"
        >
          {exportDone ? (
            <>
              <CheckCircle2 className="w-4 h-4" />
              Video Downloaded!
            </>
          ) : exporting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Exporting {exportProgress}%
            </>
          ) : (
            <>
              <Download className="w-4 h-4" />
              Download 9:16 Reel Video
            </>
          )}
        </button>
      </div>
    </div>
  );
};
