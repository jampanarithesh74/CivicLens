import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, LocateFixed, RefreshCw, X } from 'lucide-react';
import { Button } from '../ui/Button';
import { formatCoordinates, formatReadableTimestamp } from '../../utils/geo';

export interface CameraCapturePayload {
  imageDataUrl: string;
  capturedAt: string;
  lat: number | null;
  lng: number | null;
  gpsAccuracyMeters: number | null;
}

interface CameraCaptureModalProps {
  onClose: () => void;
  onCapture: (payload: CameraCapturePayload) => void;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  onClose,
  onCapture,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string>('');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraAttempt, setCameraAttempt] = useState(0);

  const [gpsStatus, setGpsStatus] = useState<'locating' | 'locked' | 'error'>('locating');
  const [gpsError, setGpsError] = useState<string>('');
  const [gpsAttempt, setGpsAttempt] = useState(0);
  const [coords, setCoords] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
  } | null>(null);
  const [nowLabel, setNowLabel] = useState<string>(() => formatReadableTimestamp(new Date()));

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  // Keep live timestamp ticking in the viewfinder footer.
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowLabel(formatReadableTimestamp(new Date()));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Start camera stream (re-runs when facingMode or retry changes).
  useEffect(() => {
    let cancelled = false;
    setCameraReady(false);
    setCameraError('');

    async function startCamera() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('In-app camera is not supported in this browser. Use gallery upload instead.');
        return;
      }

      stopStream();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraReady(true);
      } catch (err) {
        const msg =
          err instanceof DOMException && err.name === 'NotAllowedError'
            ? 'Camera permission was denied. Allow camera access in your browser settings and tap Retry, or upload a photo from your gallery.'
            : 'Unable to open the camera on this device. Tap Retry or upload a photo from your gallery instead.';
        if (!cancelled) {
          setCameraError(msg);
        }
      }
    }

    void startCamera();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [facingMode, cameraAttempt, stopStream]);

  // Continuously watch GPS while camera modal is open for fresh accuracy reading.
  useEffect(() => {
    if (!navigator.geolocation) {
      setGpsStatus('error');
      setGpsError('Location is not supported on this device.');
      return;
    }

    setGpsStatus('locating');
    setGpsError('');
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        setCoords({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: Math.round(position.coords.accuracy),
        });
        setGpsStatus('locked');
        setGpsError('');
      },
      (err) => {
        setGpsStatus('error');
        setGpsError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied. Allow location to stamp GPS coordinates.'
            : 'GPS signal unavailable right now.',
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 },
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [gpsAttempt]);

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || !cameraReady) return;

    const sourceWidth = video.videoWidth || 1280;
    const sourceHeight = video.videoHeight || 720;
    const scale = Math.min(1, 960 / sourceWidth);
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);
    const imageDataUrl = canvas.toDataURL('image/jpeg', 0.78);
    const capturedAt = formatReadableTimestamp(new Date());

    stopStream();
    onCapture({
      imageDataUrl,
      capturedAt,
      lat: coords ? coords.lat : null,
      lng: coords ? coords.lng : null,
      gpsAccuracyMeters: coords ? coords.accuracy : null,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[900] flex items-end sm:items-center justify-center p-2 sm:p-4 pb-[max(0.5rem,env(safe-area-inset-bottom))] bg-[#071229]/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="camera-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[92dvh]">
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 id="camera-modal-title" className="font-display text-base font-semibold text-[#0B1B3B] truncate">
              Capture Civic Issue Photo
            </h2>
            <p className="text-xs text-slate-500 truncate">
              Records date, time, GPS coordinates, and accuracy
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            className="inline-flex items-center justify-center w-11 h-11 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#0B1B3B] shrink-0 cursor-pointer"
            aria-label="Close camera"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto bg-[#071229]">
          <div className="relative bg-[#071229] aspect-[4/3] w-full max-h-[56dvh] overflow-hidden flex items-center justify-center">
            {cameraError ? (
              <div className="px-5 py-6 text-center text-sm text-slate-200 max-w-md space-y-3">
                <Camera className="w-8 h-8 text-slate-400 mx-auto" strokeWidth={1.5} />
                <p className="leading-relaxed">{cameraError}</p>
                <div className="pt-1 flex justify-center">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setCameraAttempt((n) => n + 1)}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Retry Camera
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                {/* Live metadata strip overlaid cleanly inside bottom edge */}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-3.5 py-2.5 text-[11px] font-mono text-white flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <span>{nowLabel}</span>
                  <span className="inline-flex items-center gap-1.5">
                    <LocateFixed className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                    {gpsStatus === 'locked' && coords
                      ? `${formatCoordinates(coords.lat, coords.lng)} (±${coords.accuracy} m)`
                      : gpsStatus === 'locating'
                        ? 'Acquiring GPS fix...'
                        : 'GPS unavailable'}
                  </span>
                </div>
              </>
            )}
          </div>

          {gpsStatus === 'error' && (
            <div className="bg-amber-50 border-t border-amber-200 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-950">
              <span>{gpsError || 'GPS location unavailable.'}</span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setGpsAttempt((n) => n + 1)}
                className="w-full sm:w-auto"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Location
              </Button>
            </div>
          )}
        </div>

        <div className="px-4 sm:px-5 py-3.5 bg-white border-t border-slate-200 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))}
            disabled={Boolean(cameraError)}
            className="w-full sm:w-auto"
          >
            <RefreshCw className="w-4 h-4" />
            Switch Camera
          </Button>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={() => {
                stopStream();
                onClose();
              }}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              disabled={!cameraReady || Boolean(cameraError)}
              onClick={handleCapture}
              className="w-full sm:w-auto"
            >
              <Camera className="w-4 h-4" />
              Capture Photo
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
