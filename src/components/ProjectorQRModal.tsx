import React, { useState, useEffect } from 'react';
import { X, QrCode, Download, RefreshCw, Radio, CheckCircle, ExternalLink } from 'lucide-react';
import { CampusEvent, EventPhase } from '../types.js';

interface ProjectorQRModalProps {
  isOpen: boolean;
  onClose: () => void;
  event: CampusEvent | null;
  onTogglePhase: (eventId: string, phase: EventPhase, active: boolean) => Promise<void>;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<globalThis.Response>;
}

export const ProjectorQRModal: React.FC<ProjectorQRModalProps> = ({
  isOpen,
  onClose,
  event,
  onTogglePhase,
  authFetch
}) => {
  const [phase, setPhase] = useState<EventPhase>('IN');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [stats, setStats] = useState<{ total: number; inCount: number; outCount: number; completedCount: number }>({
    total: 0,
    inCount: 0,
    outCount: 0,
    completedCount: 0
  });

  useEffect(() => {
    if (event) {
      // Default to whichever window is currently active, or IN
      if (event.outWindowActive && !event.inWindowActive) {
        setPhase('OUT');
      } else {
        setPhase('IN');
      }
    }
  }, [event]);

  // Fetch QR code & live event stats
  useEffect(() => {
    if (!isOpen || !event) return;

    let isMounted = true;
    setLoading(true);

    const loadQR = async () => {
      try {
        const qrRes = await authFetch(`/api/events/${event.id}/qr?phase=${phase}`);
        const qrJson = await qrRes.json();
        if (isMounted && qrJson.success) {
          setQrDataUrl(qrJson.qrDataUrl);
        }

        const evRes = await authFetch(`/api/events/${event.id}`);
        const evJson = await evRes.json();
        if (isMounted && evJson.success && evJson.stats) {
          setStats({
            total: evJson.stats.totalAttendees,
            inCount: evJson.stats.inCount,
            outCount: evJson.stats.outCount,
            completedCount: evJson.stats.completedCount
          });
        }
      } catch (err) {
        console.error('Failed to load projector QR:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadQR();
    // Poll stats every 5 seconds while projector modal is open
    const interval = setInterval(loadQR, 5000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [isOpen, event?.id, phase]);

  if (!isOpen || !event) return null;

  const isCurrentPhaseActive = phase === 'IN' ? event.inWindowActive : event.outWindowActive;

  const handleToggleCurrentPhase = async () => {
    await onTogglePhase(event.id, phase, !isCurrentPhaseActive);
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `QR_${event.title.replace(/\s+/g, '_')}_${phase}.png`;
    link.click();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
      <div className="bg-slate-900 text-white rounded-2xl shadow-2xl max-w-2xl w-full border border-slate-800 overflow-hidden flex flex-col max-h-[95vh]">
        
        {/* Top bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/60">
          <div>
            <span className="text-[11px] font-mono tracking-wider uppercase text-indigo-400">
              AUDITORIUM / KIOSK PROJECTOR MODE
            </span>
            <h2 className="text-lg font-bold text-white mt-0.5">{event.title}</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Phase switcher tabs */}
        <div className="px-6 pt-4 flex items-center justify-between">
          <div className="inline-flex p-1 bg-slate-800 rounded-lg">
            <button
              onClick={() => setPhase('IN')}
              className={`px-4 py-2 text-xs font-bold rounded-md transition-all ${
                phase === 'IN'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              TIME-IN QR (Arrival)
            </button>
            <button
              onClick={() => setPhase('OUT')}
              className={`px-4 py-2 text-xs font-bold rounded-md transition-all ${
                phase === 'OUT'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              TIME-OUT QR (Departure)
            </button>
          </div>

          {/* Quick toggle active state */}
          <button
            onClick={handleToggleCurrentPhase}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors ${
              isCurrentPhaseActive
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/30'
                : 'bg-rose-500/20 text-rose-300 border border-rose-500/30 hover:bg-rose-500/30'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${isCurrentPhaseActive ? 'bg-emerald-400' : 'bg-rose-400'}`} />
            {phase} Window: {isCurrentPhaseActive ? 'ACTIVE (Scanning OPEN)' : 'CLOSED (Scanning Paused)'}
          </button>
        </div>

        {/* Main QR Display */}
        <div className="p-6 flex flex-col items-center justify-center text-center space-y-4 flex-1">
          <div className="p-4 bg-white rounded-2xl shadow-xl relative group">
            {loading ? (
              <div className="w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center bg-slate-100 text-slate-400">
                <RefreshCw className="w-8 h-8 animate-spin" />
              </div>
            ) : qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`${phase} QR Code`}
                className="w-64 h-64 sm:w-72 sm:h-72 object-contain"
              />
            ) : null}
          </div>

          {/* Join code display fallback */}
          <div className="space-y-1">
            <div className="text-xs text-slate-400">
              Can&apos;t scan with camera? Enter {phase === 'IN' ? 'Time-In' : 'Time-Out'} Code:
            </div>
            <div className="font-mono text-3xl font-extrabold tracking-widest text-indigo-400 bg-slate-800/80 px-6 py-2 rounded-xl inline-block border border-slate-700">
              {phase === 'OUT' ? (event.timeOutCode || event.joinCode) : event.joinCode}
            </div>
          </div>

          {/* Live attendance count pill */}
          <div className="flex items-center gap-6 pt-2 text-xs font-mono">
            <div>
              <span className="text-slate-400">Time-In count: </span>
              <strong className="text-emerald-400 tabular-nums">{stats.inCount}</strong>
            </div>
            <div>
              <span className="text-slate-400">Time-Out count: </span>
              <strong className="text-indigo-400 tabular-nums">{stats.outCount}</strong>
            </div>
            <div>
              <span className="text-slate-400">Fully Completed: </span>
              <strong className="text-white tabular-nums">{stats.completedCount}</strong>
            </div>
          </div>
        </div>

        {/* Footer controls */}
        <div className="px-6 py-3 border-t border-slate-800 bg-slate-950 flex items-center justify-between text-xs">
          <span className="text-slate-400">
            {event.venue} · {event.startTime} - {event.endTime}
          </span>

          <div className="flex items-center gap-2">
            <button
              onClick={handleDownloadQr}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Download PNG
            </button>
            <button
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 font-semibold text-white transition-colors"
            >
              Exit Projector
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
