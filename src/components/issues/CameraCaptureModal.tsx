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

  const [gpsStatus, setGpsStatus] = useState<'locating' | 'locked' | 'error'>('locating');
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

  // Start camera stream.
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
            ? 'Camera permission was denied. Allow camera access in your browser settings or upload a photo from your gallery.'
            : 'Unable to open the camera on this device. You can upload a photo from your gallery instead.';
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
  }, [facingMode, stopStream]);

  // Continuously watch GPS while camera modal is open for fresh accuracy reading.
  useEffect(() => {
    if (!navigator.geolocation) {
      setGpsStatus('error');
      return;
    }

    setGpsStatus('locating');
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        setCoords({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: Math.round(position.coords.accuracy),
        });
        setGpsStatus('locked');
      },
      () => {
        setGpsStatus('error');
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 },
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, []);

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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#071229]/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="camera-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="camera-modal-title" className="font-display text-base font-semibold text-[#0B1B3B]">
              Capture Civic Issue Photo
            </h2>
            <p className="text-xs text-slate-500">
              Records capture date, time, GPS coordinates, and accuracy
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#0B1B3B] cursor-pointer"
            aria-label="Close camera"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative bg-[#071229] aspect-[4/3] w-full overflow-hidden flex items-center justify-center">
          {cameraError ? (
            <div className="px-6 text-center text-sm text-slate-200 max-w-md space-y-3">
              <Camera className="w-8 h-8 text-slate-400 mx-auto" strokeWidth={1.5} />
              <p>{cameraError}</p>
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
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/45 to-transparent px-4 py-3 text-[11px] font-mono text-white flex flex-wrap items-center justify-between gap-2">
                <span>{nowLabel}</span>
                <span className="inline-flex items-center gap-1.5">
                  <LocateFixed className="w-3.5 h-3.5 text-[#38BDF8]" />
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

        <div className="px-5 py-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))}
            disabled={Boolean(cameraError)}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Switch Camera
          </Button>

          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={() => {
                stopStream();
                onClose();
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              disabled={!cameraReady || Boolean(cameraError)}
              onClick={handleCapture}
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
