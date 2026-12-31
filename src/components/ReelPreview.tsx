import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Download,
  Loader2,
  Sparkles,
  CheckCircle2,
  Volume2,
  VolumeX,
  AlertCircle,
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
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const isExportingRef = useRef(false);

  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportDone, setExportDone] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const totalFrames = useMemo(() => {
    if (legs.length === 0) return 90;
    return legs[legs.length - 1].endFrame + outroFrames;
  }, [legs, outroFrames]);

  const keyframes = useMemo(
    () => buildCameraKeyframes(legs, introFrames, outroFrames),
    [legs, introFrames, outroFrames]
  );

  // Manage preview HTMLAudioElement cleanly whenever user uploads/removes an audio file
  useEffect(() => {
    setExportError(null);
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      URL.revokeObjectURL(previewAudioRef.current.src);
      previewAudioRef.current = null;
    }
    if (!audioFile) return;

    const url = URL.createObjectURL(audioFile);
    const audio = new Audio(url);
    audio.loop = true;
    audio.muted = muted;
    previewAudioRef.current = audio;

    return () => {
      audio.pause();
      URL.revokeObjectURL(url);
      if (previewAudioRef.current === audio) {
        previewAudioRef.current = null;
      }
    };
  }, [audioFile]);

  // Sync mute state
  useEffect(() => {
    if (previewAudioRef.current) {
      previewAudioRef.current.muted = muted;
    }
  }, [muted]);

  // Sync preview audio play/pause with reel playback (paused during export)
  useEffect(() => {
    const audio = previewAudioRef.current;
    if (!audio) return;
    if (playing && !exporting && legs.length > 0) {
      audio.play().catch(() => {
        // Browser autoplay policy may require a click; ignore silently
      });
    } else {
      audio.pause();
    }
  }, [playing, exporting, legs.length, audioFile]);

  // Clamp frame if trips shorten
  useEffect(() => {
    setFrame((f) => Math.min(f, Math.max(0, totalFrames - 1)));
  }, [totalFrames]);

  // Render current frame to canvas
  const drawCurrent = (f: number) => {
    if (isExportingRef.current) return;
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
        if (!playing && !isExportingRef.current) {
          renderFrameToCanvas(ctx, f, legs, keyframes, settings, introFrames, outroFrames);
        }
      }
    );
  };

  useEffect(() => {
    drawCurrent(frame);
  }, [frame, legs, keyframes, settings, introFrames, outroFrames, audioFile]);

  // Prevent canvas blackout after mobile file picker / tab switch
  useEffect(() => {
    const handleRestore = () => {
      if (!isExportingRef.current) {
        requestAnimationFrame(() => drawCurrent(frame));
      }
    };
    document.addEventListener('visibilitychange', handleRestore);
    window.addEventListener('focus', handleRestore);
    return () => {
      document.removeEventListener('visibilitychange', handleRestore);
      window.removeEventListener('focus', handleRestore);
    };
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
          if (next >= totalFrames) {
            if (previewAudioRef.current) previewAudioRef.current.currentTime = 0;
            return 0;
          }
          return next;
        });
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, exporting, totalFrames, legs.length]);

  // 1-Click Browser Video Export (100% client-side, rock-solid audio + video muxing)
  const handleExport = async () => {
    const canvas = canvasRef.current;
    if (!canvas || legs.length === 0 || exporting) return;

    isExportingRef.current = true;
    setExporting(true);
    setExportDone(false);
    setExportError(null);
    setExportProgress(2);
    setPlaying(false);
    previewAudioRef.current?.pause();

    let audioCtx: AudioContext | null = null;
    let audioSource: AudioBufferSourceNode | null = null;

    try {
      // 1. Preload all satellite tiles along the camera path
      await preloadTilesForTimeline(keyframes, totalFrames);
      setExportProgress(12);

      // 2. Render frame 0 BEFORE starting MediaRecorder so the opening keyframe is never black
      const ctx = canvas.getContext('2d')!;
      renderFrameToCanvas(ctx, 0, legs, keyframes, settings, introFrames, outroFrames);

      const videoStream = canvas.captureStream(FPS);
      const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
      let hasAudioTrack = false;

      // 3. Decode & attach uploaded audio via a fresh MediaStream (never mutate captureStream in-place)
      if (audioFile) {
        try {
          const AudioCtxClass =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          audioCtx = new AudioCtxClass();
          if (audioCtx.state === 'suspended') {
            await audioCtx.resume();
          }

          const arrayBuf = await audioFile.arrayBuffer();
          // Copy buffer before decodeAudioData (Safari detaches the original ArrayBuffer)
          const audioBuf = await audioCtx.decodeAudioData(arrayBuf.slice(0));
          const dest = audioCtx.createMediaStreamDestination();
          const gain = audioCtx.createGain();
          gain.gain.value = 0.85;

          audioSource = audioCtx.createBufferSource();
          audioSource.buffer = audioBuf;
          audioSource.loop = true;
          audioSource.connect(gain);
          gain.connect(dest);

          const audioTracks = dest.stream.getAudioTracks();
          if (audioTracks.length > 0) {
            tracks.push(...audioTracks);
            hasAudioTrack = true;
          }
        } catch {
          setExportError(
            'Could not decode your audio file — exporting video without audio. Try standard MP3 or WAV.'
          );
          if (audioCtx) {
            await audioCtx.close().catch(() => {});
            audioCtx = null;
          }
        }
      }

      // Build a brand-new combined MediaStream so Chromium doesn't drop video frames when audio is added
      const combinedStream = new MediaStream(tracks);

      // Pick the most reliable MediaRecorder container+codec for audio+video
      // Note: On Chrome/Edge, WebM (vp9/vp8 + opus) muxes canvas+WebAudio cleanly without black frames,
      // while Safari supports native video/mp4.
      const isSafari =
        /^((?!chrome|android).)*safari/i.test(navigator.userAgent);

      const mimeCandidates =
        hasAudioTrack && !isSafari
          ? [
              'video/webm;codecs=vp9,opus',
              'video/webm;codecs=vp8,opus',
              'video/webm',
              'video/mp4',
            ]
          : [
              'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
              'video/mp4',
              'video/webm;codecs=vp9,opus',
              'video/webm;codecs=vp8',
              'video/webm',
            ];

      const mimeType =
        mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';

      const recorderOptions: MediaRecorderOptions = {
        videoBitsPerSecond: 6_500_000,
        ...(hasAudioTrack ? { audioBitsPerSecond: 128_000 } : {}),
        ...(mimeType ? { mimeType } : {}),
      };

      const recorder = new MediaRecorder(combinedStream, recorderOptions);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      const stopped = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });

      // Start audio right as recording begins, and flush chunks every 250ms
      audioSource?.start(0);
      recorder.start(250);

      const frameMs = 1000 / FPS;
      let lastUiUpdate = 0;

      for (let f = 0; f < totalFrames; f++) {
        const start = performance.now();
        renderFrameToCanvas(ctx, f, legs, keyframes, settings, introFrames, outroFrames);

        // Throttle React progress bar updates to ~10Hz so UI never stalls canvas capture
        if (start - lastUiUpdate > 100 || f === totalFrames - 1) {
          lastUiUpdate = start;
          setExportProgress(12 + Math.round((f / totalFrames) * 86));
        }

        const elapsed = performance.now() - start;
        const wait = Math.max(4, frameMs - elapsed);
        await new Promise((r) => setTimeout(r, wait));
      }

      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      try {
        audioSource?.stop();
      } catch {
        // Ignore if already stopped
      }
      await stopped;

      if (audioCtx) {
        await audioCtx.close().catch(() => {});
      }
      combinedStream.getTracks().forEach((t) => t.stop());

      const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `travelmapreel-${settings.year || '2026'}.${ext}`;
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
    } catch {
      setExportError('Video export failed on this browser. Please try Chrome or Safari.');
    } finally {
      isExportingRef.current = false;
      setExporting(false);
      // Restore crisp canvas preview immediately after export
      requestAnimationFrame(() => drawCurrent(frame));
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
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={legs.length === 0 || exporting}
            onClick={() => setPlaying((p) => !p)}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition disabled:opacity-40 cursor-pointer shrink-0"
            title={playing ? 'Pause' : 'Play'}
          >
            {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>

          <button
            type="button"
            disabled={legs.length === 0 || exporting}
            onClick={() => {
              setFrame(0);
              if (previewAudioRef.current) previewAudioRef.current.currentTime = 0;
              setPlaying(true);
            }}
            className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/15 flex items-center justify-center text-zinc-300 transition disabled:opacity-40 cursor-pointer shrink-0"
            title="Restart"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          {audioFile && (
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/15 flex items-center justify-center text-emerald-300 transition cursor-pointer shrink-0"
              title={muted ? 'Unmute preview audio' : 'Mute preview audio'}
            >
              {muted ? <VolumeX className="w-4 h-4 text-zinc-400" /> : <Volume2 className="w-4 h-4" />}
            </button>
          )}

          <input
            type="range"
            min={0}
            max={Math.max(0, totalFrames - 1)}
            value={frame}
            disabled={legs.length === 0 || exporting}
            onChange={(e) => {
              const nextF = Number(e.target.value);
              setPlaying(false);
              setFrame(nextF);
              if (previewAudioRef.current) {
                previewAudioRef.current.currentTime = nextF / FPS;
              }
            }}
            className="flex-1 min-w-0 accent-emerald-400 cursor-pointer"
          />

          <span className="text-[11px] font-mono text-zinc-400 tabular-nums shrink-0">
            {currentSec}s / {durationSec}s
          </span>
        </div>

        {exportError && (
          <div className="flex items-start gap-2 rounded-xl bg-amber-400/10 border border-amber-300/25 px-3 py-2 text-[11px] text-amber-200 leading-snug">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-300" />
            <span>{exportError}</span>
          </div>
        )}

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
