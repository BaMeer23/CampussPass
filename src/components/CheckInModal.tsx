import React, { useState, useRef, useEffect } from 'react';
import { X, Camera, QrCode, KeyRound, CheckCircle2, AlertCircle, RefreshCw, Upload, LogIn, LogOut } from 'lucide-react';
import jsQR from 'jsqr';
import { CampusEvent, EventPhase, StudentProfile, CheckInResponse } from '../types.js';
import { playSuccessChime, playErrorBuzz } from '../utils/audio.js';

interface CheckInModalProps {
  isOpen: boolean;
  onClose: () => void;
  student: StudentProfile;
  preSelectedEvent?: CampusEvent | null;
  preSelectedPhase?: EventPhase;
  onSuccess: () => void;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<globalThis.Response>;
}

export const CheckInModal: React.FC<CheckInModalProps> = ({
  isOpen,
  onClose,
  student,
  preSelectedEvent,
  preSelectedPhase = 'IN',
  onSuccess,
  authFetch
}) => {
  const phase: EventPhase = preSelectedPhase;
  const isTimeIn = phase === 'IN';

  const [method, setMethod] = useState<'camera' | 'code' | 'file'>('camera');
  const [joinCodeInput, setJoinCodeInput] = useState<string>('');

  // Camera state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const animationFrameId = useRef<number | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  // Submission state
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [result, setResult] = useState<CheckInResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Reset modal state whenever opened or phase changes
  useEffect(() => {
    if (isOpen) {
      setResult(null);
      setErrorMsg(null);
      setJoinCodeInput('');
      setMethod('camera');
    }
  }, [isOpen, preSelectedPhase, preSelectedEvent?.id]);

  // Manage camera lifecycle
  useEffect(() => {
    if (isOpen && method === 'camera' && !result) {
      startCamera();
    } else {
      stopCamera();
    }

    return () => {
      stopCamera();
    };
  }, [isOpen, method, result]);

  const startCamera = async () => {
    stopCamera();
    setCameraError(null);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Camera access is not supported on this browser. Please use the Event Join Code tab.');
        setMethod('code');
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 640 }, height: { ideal: 480 } }
      });

      mediaStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.setAttribute('playsinline', 'true');
        await videoRef.current.play();
        setCameraActive(true);
        scanFrame();
      }
    } catch (err: any) {
      console.warn('Camera stream error:', err);
      setCameraError('Unable to access camera or permission denied. You can enter the 6-digit Event Join Code instead.');
      setCameraActive(false);
    }
  };

  const stopCamera = () => {
    if (animationFrameId.current) {
      cancelAnimationFrame(animationFrameId.current);
      animationFrameId.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }
    setCameraActive(false);
  };

  // Continuous frame scanning for QR
  const scanFrame = () => {
    if (!videoRef.current || !canvasRef.current || !cameraActive) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d', { willReadFrequently: true });

    if (context && video.readyState === video.HAVE_ENOUGH_DATA) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      context.drawImage(video, 0, 0, canvas.width, canvas.height);

      const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'dontInvert'
      });

      if (code && code.data) {
        handleQrPayload(code.data);
        return;
      }
    }

    animationFrameId.current = requestAnimationFrame(scanFrame);
  };

  // Process decoded QR payload strictly for the active phase (Time-In only or Time-Out only)
  const handleQrPayload = async (rawText: string) => {
    stopCamera();

    let targetEventId = '';
    let targetJoinCode = '';

    try {
      const parsed = JSON.parse(rawText);
      if (parsed.phase && (parsed.phase === 'IN' || parsed.phase === 'OUT') && parsed.phase !== phase) {
        setErrorMsg(
          isTimeIn
            ? 'This QR code is for Time-Out. Please open Time-Out to scan it.'
            : 'This QR code is for Time-In. Please open Time-In to scan it.'
        );
        playErrorBuzz();
        return;
      }
      if (parsed.eventId) targetEventId = parsed.eventId;
      if (parsed.joinCode) targetJoinCode = parsed.joinCode;
    } catch {
      if (rawText.trim().length <= 10) {
        targetJoinCode = rawText.trim();
      }
    }

    if (!targetEventId && !targetJoinCode) {
      setErrorMsg('Invalid QR code format. Please scan an official CampusPass event QR code.');
      playErrorBuzz();
      return;
    }

    await executeCheckIn({
      eventId: targetEventId || undefined,
      joinCode: targetJoinCode || undefined,
      method: 'qr'
    });
  };

  // File upload QR scanner
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const decoded = jsQR(imgData.data, imgData.width, imgData.height);
          if (decoded && decoded.data) {
            handleQrPayload(decoded.data);
          } else {
            setErrorMsg('No readable QR code found in the uploaded image. Please try another image or enter the 6-digit code.');
            playErrorBuzz();
          }
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  // Execute check-in / check-out API call
  const executeCheckIn = async (overrideParams: {
    eventId?: string;
    joinCode?: string;
    method: 'qr' | 'code';
  }) => {
    setSubmitting(true);
    setErrorMsg(null);
    setResult(null);

    try {
      const response = await authFetch('/api/check-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: overrideParams.eventId || undefined,
          joinCode: overrideParams.joinCode || undefined,
          phase,
          studentId: student.studentId,
          name: student.name,
          section: student.section,
          yearLevel: student.yearLevel,
          department: student.department,
          email: student.email,
          method: overrideParams.method
        })
      });

      const data: CheckInResponse = await response.json();

      if (!response.ok || !data.success) {
        setErrorMsg(data.message || `${isTimeIn ? 'Time-In' : 'Time-Out'} failed. Please verify the code and window status.`);
        playErrorBuzz();
      } else {
        setResult(data);
        const isCompleted = data.record?.status === 'completed';
        playSuccessChime(isCompleted);
        onSuccess();
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Network error occurred. Please try again.');
      playErrorBuzz();
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = joinCodeInput.trim();
    if (!cleanCode) {
      setErrorMsg('Please enter the 6-digit event code.');
      return;
    }
    if (!/^\d{6}$/.test(cleanCode)) {
      setErrorMsg('Invalid code format. Please enter all 6 digits of the event code.');
      return;
    }
    executeCheckIn({
      joinCode: cleanCode,
      method: 'code'
    });
  };

  const resetForNext = () => {
    setResult(null);
    setErrorMsg(null);
    setJoinCodeInput('');
    if (method === 'camera') {
      startCamera();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl max-w-lg w-full border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[92vh]">

        {/* Header: Strictly Time-In OR Time-Out */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                isTimeIn
                  ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60'
                  : 'bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800/60'
              }`}
            >
              {isTimeIn ? <LogIn className="w-4 h-4" /> : <LogOut className="w-4 h-4" />}
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {isTimeIn ? 'Time-In Check-In' : 'Time-Out Check-Out'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {preSelectedEvent
                  ? `${preSelectedEvent.title} · ${isTimeIn ? 'Arrival Only' : 'Departure Only'}`
                  : isTimeIn
                  ? 'Record your event arrival (Time-In)'
                  : 'Record your event departure (Time-Out)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Success Result View */}
        {result && result.record ? (
          <div className="p-6 text-center space-y-4 overflow-y-auto">
            <div
              className={`w-14 h-14 mx-auto rounded-full flex items-center justify-center ${
                isTimeIn
                  ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400'
                  : 'bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400'
              }`}
            >
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div>
              <span
                className={`text-xs font-semibold px-2.5 py-0.5 rounded ${
                  isTimeIn
                    ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                    : 'bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300'
                }`}
              >
                {isTimeIn
                  ? 'Time-In Recorded'
                  : result.record.status === 'completed'
                  ? 'Time-Out Recorded · Completed'
                  : 'Time-Out Recorded'}
              </span>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-2">
                {result.message}
              </h3>
            </div>

            {/* Receipt */}
            <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-lg p-4 text-left space-y-2 text-xs">
              <div className="flex justify-between border-b border-slate-200/60 dark:border-slate-800 pb-1.5">
                <span className="text-slate-500 dark:text-slate-400">Event</span>
                <span className="font-semibold text-slate-900 dark:text-white text-right">
                  {result.event?.title || result.record.eventTitle}
                </span>
              </div>
              <div className="flex justify-between border-b border-slate-200/60 dark:border-slate-800 pb-1.5">
                <span className="text-slate-500 dark:text-slate-400">Participant</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {result.record.name} ({result.record.studentId})
                </span>
              </div>
              <div className="flex justify-between border-b border-slate-200/60 dark:border-slate-800 pb-1.5">
                <span className="text-slate-500 dark:text-slate-400">Section & Year</span>
                <span className="text-slate-800 dark:text-slate-200">
                  {result.record.section} · {result.record.yearLevel}
                </span>
              </div>
              {isTimeIn && result.record.timeIn && (
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Time-In (Recorded)</span>
                  <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                    {new Date(result.record.timeIn).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit'
                    })}
                  </span>
                </div>
              )}
              {!isTimeIn && result.record.timeOut && (
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Time-Out (Recorded)</span>
                  <span className="font-mono tabular-nums font-semibold text-indigo-700 dark:text-indigo-400">
                    {new Date(result.record.timeOut).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit'
                    })}
                  </span>
                </div>
              )}
            </div>

            <div className="pt-2 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={resetForNext}
                className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
              >
                Scan Another
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-500 rounded-lg transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="p-6 space-y-4 overflow-y-auto">
            {/* Error banner */}
            {errorMsg && (
              <div
                role="alert"
                className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/70 rounded-lg text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <span className="font-semibold">{isTimeIn ? 'Time-In Notice: ' : 'Time-Out Notice: '}</span>
                  {errorMsg}
                </div>
              </div>
            )}

            {/* Method switch tabs */}
            <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 pb-2">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setMethod('camera');
                }}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                  method === 'camera'
                    ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                Live Camera QR
              </button>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setMethod('code');
                }}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                  method === 'code'
                    ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                Event Join Code
              </button>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setMethod('file');
                }}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                  method === 'file'
                    ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                Upload QR
              </button>
            </div>

            {/* CAMERA SCANNER */}
            {method === 'camera' && (
              <div className="space-y-3">
                <div className="relative aspect-4/3 bg-slate-950 rounded-xl overflow-hidden flex items-center justify-center border border-slate-800">
                  <video
                    ref={videoRef}
                    className="w-full h-full object-cover"
                    muted
                  />
                  <canvas ref={canvasRef} className="hidden" />

                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                    <div className="w-48 h-48 border-2 border-indigo-400/80 rounded-lg relative">
                      <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-white" />
                      <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-white" />
                      <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-white" />
                      <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-white" />
                      <div className="w-full h-0.5 bg-indigo-400 shadow-[0_0_8px_#818cf8] animate-pulse mt-24" />
                    </div>
                  </div>

                  {!cameraActive && (
                    <div className="absolute inset-0 bg-slate-900/90 flex flex-col items-center justify-center p-4 text-center text-white">
                      <p className="text-xs text-slate-300 mb-3">{cameraError || 'Initializing camera...'}</p>
                      <button
                        type="button"
                        onClick={startCamera}
                        className="px-3 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 rounded-md flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Retry Camera
                      </button>
                    </div>
                  )}
                </div>

                <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                  Aim your camera at the Event Projector {isTimeIn ? 'Time-In' : 'Time-Out'} QR code.
                </p>
              </div>
            )}

            {/* FILE UPLOAD QR */}
            {method === 'file' && (
              <div className="space-y-3">
                <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-6 text-center hover:border-slate-400 dark:hover:border-slate-500 bg-slate-50/50 dark:bg-slate-950/50 transition-colors">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                    id="qr-file-input"
                  />
                  <label
                    htmlFor="qr-file-input"
                    className="cursor-pointer flex flex-col items-center justify-center gap-2"
                  >
                    <div className="w-10 h-10 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                      <QrCode className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Upload {isTimeIn ? 'Time-In' : 'Time-Out'} QR screenshot or photo
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Supports PNG, JPG, and WEBP images from your device
                    </span>
                  </label>
                </div>
              </div>
            )}

            {/* MANUAL JOIN CODE (NO SELECT ACTIVE EVENT DROPDOWN) */}
            {method === 'code' && (
              <form onSubmit={handleManualSubmit} noValidate className="space-y-4">
                <div>
                  <label htmlFor="manual-join-code" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    6-Digit {isTimeIn ? 'Time-In' : 'Time-Out'} Code *
                  </label>
                  <input
                    id="manual-join-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={joinCodeInput}
                    onChange={e => {
                      setJoinCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="Enter 6-digit code (e.g., 123456)"
                    className="w-full px-3 py-2.5 text-base font-mono font-bold tracking-widest rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-center"
                  />
                  <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 text-center">
                    Enter the 6-digit {isTimeIn ? 'Time-In' : 'Time-Out'} code shown on the event projector.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className={`w-full py-2.5 px-4 text-xs font-bold text-white rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer ${
                    isTimeIn
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-indigo-600 hover:bg-indigo-700'
                  }`}
                >
                  {submitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Verifying with Server...
                    </>
                  ) : (
                    <span>{isTimeIn ? 'Submit Time-In' : 'Submit Time-Out'}</span>
                  )}
                </button>
              </form>
            )}

            {/* Current student identifier summary */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>{isTimeIn ? 'Timing in as:' : 'Timing out as:'}</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {student.name} · {student.section}
              </span>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
