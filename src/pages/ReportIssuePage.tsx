import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUp,
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  LocateFixed,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useIssues } from '../context/IssuesContext';
import { useUserLocation } from '../hooks/useUserLocation';
import { DEFAULT_MAP_CENTER } from '../data/catalog';
import {
  MUNICIPAL_CORPORATIONS,
  MunicipalCorporation,
  resolveDepartment,
} from '../config/departments';
import { CITIZEN_NAV_ITEMS } from '../data/navigation';
import { CaptureSource, IssueCategory, IssueSeverity } from '../types/civic';
import {
  compressImageToDataUrl,
  formatCoordinates,
  formatReadableTimestamp,
} from '../utils/geo';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { IssueMap } from '../components/issues/IssueMap';
import { IssueImage } from '../components/ui/IssueImage';
import {
  CameraCaptureModal,
  CameraCapturePayload,
} from '../components/issues/CameraCaptureModal';
import { StatusBadge } from '../components/ui/Badges';
import { PrototypeNotice } from '../components/ui/StateViews';

const CATEGORY_OPTIONS = Object.values(IssueCategory);
const SEVERITY_OPTIONS = Object.values(IssueSeverity);
const ALLOWED_UPLOAD_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const FIELD_LIMITS = {
  titleMin: 5,
  titleMax: 120,
  descriptionMin: 15,
  descriptionMax: 1500,
  severityReasonMax: 300,
  locationMin: 1,
  locationMax: 250,
  districtMax: 120,
} as const;

interface AnalysisResult {
  isCivicIssue: boolean;
  category: string;
  severity: 'low' | 'medium' | 'high';
  title: string;
  description: string;
  severityReason: string;
}

type AnalysisState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; result: AnalysisResult }
  | { status: 'error'; message: string };

interface FormErrors {
  title?: string;
  category?: string;
  description?: string;
  severityReason?: string;
  location?: string;
  district?: string;
  image?: string;
}

function mapSeverityFromAi(value: 'low' | 'medium' | 'high'): IssueSeverity {
  if (value === 'high') return IssueSeverity.HIGH;
  if (value === 'medium') return IssueSeverity.MEDIUM;
  return IssueSeverity.LOW;
}

function mapCategoryFromAi(value: string): IssueCategory | '' {
  const match = CATEGORY_OPTIONS.find((opt) => opt.toLowerCase() === value.toLowerCase());
  return match ?? '';
}

export const ReportIssuePage: React.FC = () => {
  const navigate = useNavigate();
  const {
    issues,
    addIssue,
    toggleUpvote,
    findNearbyDuplicate,
    userName,
    departmentMapping,
    municipalCorporation,
    setMunicipalCorporation,
  } = useIssues();
  const { center: userCenter, hasLocation } = useUserLocation();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const analysisAbortRef = useRef<AbortController | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [processingImage, setProcessingImage] = useState(false);

  const [captureSource, setCaptureSource] = useState<CaptureSource>('gallery');
  const [capturedAt, setCapturedAt] = useState<string>('');
  const [captureCoords, setCaptureCoords] = useState<{
    lat: number;
    lng: number;
    accuracy: number | null;
  } | null>(null);
  const [locationVerified, setLocationVerified] = useState(false);

  const [analysisState, setAnalysisState] = useState<AnalysisState>({ status: 'idle' });
  const [notCivicDismissed, setNotCivicDismissed] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<IssueCategory | ''>('');
  const [severity, setSeverity] = useState<IssueSeverity>(IssueSeverity.MEDIUM);
  const [severityReason, setSeverityReason] = useState('');
  const [aiAnalyzed, setAiAnalyzed] = useState(false);
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [district, setDistrict] = useState('Central District');

  const [lat, setLat] = useState<number>(userCenter[0]);
  const [lng, setLng] = useState<number>(userCenter[1]);
  const [hasCustomPin, setHasCustomPin] = useState(false);
  const [geoMessage, setGeoMessage] = useState<{ type: 'info' | 'error'; text: string } | null>(null);
  const [locating, setLocating] = useState(false);

  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (hasLocation && !hasCustomPin) {
      setLat(userCenter[0]);
      setLng(userCenter[1]);
    }
  }, [hasLocation, hasCustomPin, userCenter]);

  useEffect(() => {
    return () => {
      analysisAbortRef.current?.abort();
    };
  }, []);

  const assignedDepartment = useMemo(() => {
    if (!category) return '';
    return resolveDepartment(category, municipalCorporation, departmentMapping);
  }, [category, municipalCorporation, departmentMapping]);

  const duplicateMatch = useMemo(() => {
    if (!category) return null;
    return findNearbyDuplicate(category, lat, lng, 50);
  }, [category, lat, lng, findNearbyDuplicate]);

  const runAiAnalysis = async (imageDataUrl: string) => {
    analysisAbortRef.current?.abort();
    const controller = new AbortController();
    analysisAbortRef.current = controller;

    setAnalysisState({ status: 'loading' });
    setNotCivicDismissed(false);

    try {
      const response = await fetch('/api/analyze-issue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl }),
        signal: controller.signal,
      });

      const payload = (await response.json().catch(() => ({}))) as Partial<AnalysisResult> & {
        error?: string;
      };

      if (!response.ok) {
        setAnalysisState({
          status: 'error',
          message:
            payload.error ||
            'Could not analyze this photo right now. You can complete and submit the form manually.',
        });
        return;
      }

      const result: AnalysisResult = {
        isCivicIssue: Boolean(payload.isCivicIssue),
        category: String(payload.category || ''),
        severity:
          payload.severity === 'high' || payload.severity === 'medium' || payload.severity === 'low'
            ? payload.severity
            : 'low',
        title: String(payload.title || '').trim(),
        description: String(payload.description || '').trim(),
        severityReason: String(payload.severityReason || '').trim(),
      };

      setAnalysisState({ status: 'success', result });
      setSeverityReason(result.severityReason);
      setAiAnalyzed(true);

      if (result.isCivicIssue) {
        const mappedCategory = mapCategoryFromAi(result.category);
        if (mappedCategory) {
          setCategory(mappedCategory);
          setErrors((prev) => ({ ...prev, category: undefined }));
        }
        setSeverity(mapSeverityFromAi(result.severity));
        if (result.title) {
          setTitle(result.title);
          setErrors((prev) => ({ ...prev, title: undefined }));
        }
        if (result.description) {
          setDescription(result.description);
          setErrors((prev) => ({ ...prev, description: undefined }));
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setAnalysisState({
        status: 'error',
        message:
          'Unable to reach the photo analysis service. You can still fill out and submit the form manually.',
      });
    }
  };

  const handleCameraCapture = (payload: CameraCapturePayload) => {
    setCameraOpen(false);
    setPreviewUrl(payload.imageDataUrl);
    setSelectedFileName(`Camera capture (${payload.capturedAt})`);
    setCaptureSource('camera');
    setCapturedAt(payload.capturedAt);
    setErrors((prev) => ({ ...prev, image: undefined }));

    if (payload.lat !== null && payload.lng !== null) {
      setCaptureCoords({
        lat: payload.lat,
        lng: payload.lng,
        accuracy: payload.gpsAccuracyMeters,
      });
      setLocationVerified(true);
      setLat(payload.lat);
      setLng(payload.lng);
      setHasCustomPin(true);
      if (!address.trim()) {
        setAddress(`Captured at ${formatCoordinates(payload.lat, payload.lng)}`);
      }
      setGeoMessage({
        type: 'info',
        text: `Map pin auto-filled from camera GPS: ${formatCoordinates(payload.lat, payload.lng)}${
          payload.gpsAccuracyMeters !== null ? ` (±${payload.gpsAccuracyMeters} m accuracy)` : ''
        }.`,
      });
    } else {
      setCaptureCoords(null);
      setLocationVerified(false);
      setGeoMessage({
        type: 'error',
        text: 'Camera captured photo, but GPS was unavailable. Place the pin manually on the map.',
      });
    }

    void runAiAnalysis(payload.imageDataUrl);
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_UPLOAD_TYPES.has(file.type)) {
      setErrors((prev) => ({
        ...prev,
        image: 'Unsupported image format. Please select a JPG, PNG, or WebP photo.',
      }));
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setProcessingImage(true);
    setErrors((prev) => ({ ...prev, image: undefined }));
    try {
      const compressed = await compressImageToDataUrl(file);
      if (!/^data:image\/(jpeg|webp|png);base64,/.test(compressed)) {
        throw new Error('Unsupported image format. Please select a JPG, PNG, or WebP photo.');
      }
      setPreviewUrl(compressed);
      setSelectedFileName(file.name);
      setCaptureSource('gallery');
      setCapturedAt(formatReadableTimestamp(new Date()));
      setCaptureCoords(null);
      setLocationVerified(false);
      setProcessingImage(false);
      void runAiAnalysis(compressed);
    } catch (err) {
      setProcessingImage(false);
      setErrors((prev) => ({
        ...prev,
        image:
          err instanceof Error && err.message
            ? err.message
            : 'Could not read that image file. Try a JPG, PNG, or WebP photo.',
      }));
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const clearImage = () => {
    analysisAbortRef.current?.abort();
    setSelectedFileName(null);
    setPreviewUrl('');
    setCaptureSource('gallery');
    setCapturedAt('');
    setCaptureCoords(null);
    setLocationVerified(false);
    setAnalysisState({ status: 'idle' });
    setNotCivicDismissed(false);
    setSeverityReason('');
    setAiAnalyzed(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleUseGeolocation = () => {
    if (!navigator.geolocation) {
      setGeoMessage({
        type: 'error',
        text: 'Browser geolocation is not supported on this device. Click directly on the map to place the pin.',
      });
      return;
    }

    setLocating(true);
    setGeoMessage(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nextLat = position.coords.latitude;
        const nextLng = position.coords.longitude;
        setLat(nextLat);
        setLng(nextLng);
        setHasCustomPin(true);
        if (!address.trim()) {
          setAddress(`Pinned location (${formatCoordinates(nextLat, nextLng)})`);
        }
        setGeoMessage({
          type: 'info',
          text: `Location detected at ${formatCoordinates(nextLat, nextLng)} (±${Math.round(
            position.coords.accuracy,
          )} m).`,
        });
        setLocating(false);
      },
      (err) => {
        const message =
          err.code === err.PERMISSION_DENIED
            ? 'Location permission was denied. Click directly on the map to set the issue pin.'
            : 'Unable to fetch GPS position right now. Click directly on the map to set the pin.';
        setGeoMessage({ type: 'error', text: message });
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleMapPick = (nextLat: number, nextLng: number) => {
    setLat(nextLat);
    setLng(nextLng);
    setHasCustomPin(true);
    setGeoMessage({
      type: 'info',
      text: `Pin updated to ${formatCoordinates(nextLat, nextLng)}.`,
    });
  };

  const validate = () => {
    const next: FormErrors = {};
    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();
    const trimmedReason = severityReason.trim();
    const trimmedAddress = address.trim();
    const trimmedDistrict = district.trim();

    if (!category) {
      next.category = 'Select an issue category.';
    }
    if (!trimmedTitle || trimmedTitle.length < FIELD_LIMITS.titleMin) {
      next.title = `Enter a short summary title (at least ${FIELD_LIMITS.titleMin} characters).`;
    } else if (trimmedTitle.length > FIELD_LIMITS.titleMax) {
      next.title = `Title must be ${FIELD_LIMITS.titleMax} characters or fewer.`;
    }
    if (!trimmedDesc || trimmedDesc.length < FIELD_LIMITS.descriptionMin) {
      next.description = `Describe the issue in at least ${FIELD_LIMITS.descriptionMin} characters.`;
    } else if (trimmedDesc.length > FIELD_LIMITS.descriptionMax) {
      next.description = `Description must be ${FIELD_LIMITS.descriptionMax} characters or fewer.`;
    }
    if (trimmedReason.length > FIELD_LIMITS.severityReasonMax) {
      next.severityReason = `Severity reason must be ${FIELD_LIMITS.severityReasonMax} characters or fewer.`;
    }
    if (!trimmedAddress) {
      next.location = 'Provide a street address or intersection.';
    } else if (trimmedAddress.length > FIELD_LIMITS.locationMax) {
      next.location = `Street address must be ${FIELD_LIMITS.locationMax} characters or fewer.`;
    }
    if (trimmedDistrict.length > FIELD_LIMITS.districtMax) {
      next.district = `Ward / District must be ${FIELD_LIMITS.districtMax} characters or fewer.`;
    }
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      next.location = 'Selected map coordinates are invalid. Click on the map to pick a valid location.';
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submittingRef.current || isSubmitting) return;
    if (!validate() || !category) return;

    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError('');

    try {
      const department = resolveDepartment(category, municipalCorporation, departmentMapping);

      const created = await addIssue({
        title,
        description,
        category,
        department,
        severity,
        severityReason: severityReason.trim() || undefined,
        aiAnalyzed,
        captureSource,
        capturedAt: capturedAt || formatReadableTimestamp(new Date()),
        gpsAccuracyMeters: captureCoords?.accuracy ?? undefined,
        locationVerified,
        location: address,
        district,
        lat,
        lng,
        imageUrl: previewUrl,
      });

      navigate(`/issues/${created.id}`);
    } catch (err) {
      setSubmitError(
        err instanceof Error && err.message
          ? err.message
          : 'Could not submit your report right now. Please check your connection and try again.',
      );
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    clearImage();
    setTitle('');
    setCategory('');
    setSeverity(IssueSeverity.MEDIUM);
    setSeverityReason('');
    setAiAnalyzed(false);
    setDescription('');
    setAddress('');
    setDistrict('Central District');
    setLat(hasLocation ? userCenter[0] : DEFAULT_MAP_CENTER[0]);
    setLng(hasLocation ? userCenter[1] : DEFAULT_MAP_CENTER[1]);
    setHasCustomPin(false);
    setGeoMessage(null);
    setErrors({});
  };

  return (
    <DashboardLayout
      portalLabel="Citizen Portal"
      breadcrumb="CivicLens / Citizen Portal / Report Issue"
      pageTitle="Report a Civic Issue"
      navItems={CITIZEN_NAV_ITEMS}
      userName={userName || 'Citizen'}
      userSubtitle="Citizen Profile"
    >
      <div className="max-w-4xl">
        <PrototypeNotice
          className="mb-6"
          message="Capture a photo in-app to stamp date, time, GPS coordinates, and accuracy onto the report and auto-fill the map pin. Gallery uploads are labeled location not verified."
        />

        {submitError && (
          <div role="alert" className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {submitError}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-6">
          {/* 1. Camera Capture / Gallery Upload + Gemini Vision analysis */}
          <Card padding="md" className="space-y-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0B1B3B]">
                01. Photo Evidence &amp; Automatic Inspection
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Use the in-app camera for GPS-verified evidence, or upload from your gallery.
              </p>
            </div>

            <input
              ref={fileInputRef}
              id="issue-photo-input"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="sr-only"
            />

            {previewUrl ? (
              <div className="flex flex-col sm:flex-row gap-4 items-start">
                <div className="relative w-full sm:w-64 aspect-[4/3] rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                  <img
                    src={previewUrl}
                    alt="Selected civic issue preview"
                    className="w-full h-full object-cover"
                  />
                  {/* Metadata stamp overlaid on photo preview */}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/55 to-transparent px-3 py-2 text-[11px] font-mono text-white space-y-0.5">
                    {captureSource === 'camera' && locationVerified && captureCoords ? (
                      <>
                        <p className="font-semibold text-emerald-300">GPS verified camera capture</p>
                        <p>{capturedAt}</p>
                        <p>
                          {formatCoordinates(captureCoords.lat, captureCoords.lng)}
                          {captureCoords.accuracy !== null ? ` (±${captureCoords.accuracy} m)` : ''}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="font-semibold text-amber-300">Location not verified</p>
                        <p>
                          {captureSource === 'camera'
                            ? 'Camera capture without GPS fix'
                            : 'Gallery upload'}
                        </p>
                        {capturedAt && <p>{capturedAt}</p>}
                      </>
                    )}
                  </div>
                </div>

                <div className="flex-1 min-w-0 space-y-2">
                  <p className="text-sm font-medium text-[#0B1B3B] truncate">
                    {selectedFileName || 'Selected photo'}
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {captureSource === 'camera' && locationVerified
                      ? 'Date, time, GPS coordinates, and accuracy recorded at capture and applied to the map pin.'
                      : 'Location not verified — consider taking a live in-app photo when at the site, or confirm the map pin below.'}
                  </p>
                  <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 pt-2">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => setCameraOpen(true)}
                      className="w-full sm:w-auto"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Retake with Camera
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full sm:w-auto"
                    >
                      Choose Gallery File
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={analysisState.status === 'loading'}
                      onClick={() => void runAiAnalysis(previewUrl)}
                      className="w-full sm:w-auto"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${analysisState.status === 'loading' ? 'animate-spin' : ''}`}
                      />
                      Re-analyze
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={clearImage} className="w-full sm:w-auto">
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setCameraOpen(true)}
                  className="py-8 px-5 rounded-xl border border-dashed border-[#2563EB]/60 bg-[#EFF6FF]/60 hover:bg-[#EFF6FF] transition-colors flex flex-col items-center justify-center text-center cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-lg bg-[#2563EB] text-white flex items-center justify-center mb-3">
                    <Camera className="w-5 h-5" strokeWidth={1.75} />
                  </div>
                  <span className="text-sm font-semibold text-[#0B1B3B]">
                    Take Photo (In-App Camera)
                  </span>
                  <span className="text-xs text-slate-600 mt-1">
                    Records date, time, GPS &amp; accuracy
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={processingImage}
                  className="py-8 px-5 rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] hover:bg-slate-100 transition-colors flex flex-col items-center justify-center text-center cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-lg bg-white border border-slate-200 text-[#0B1B3B] flex items-center justify-center mb-3">
                    <ImagePlus className="w-5 h-5" strokeWidth={1.75} />
                  </div>
                  <span className="text-sm font-medium text-[#0B1B3B]">
                    {processingImage ? 'Processing image...' : 'Upload from Gallery'}
                  </span>
                  <span className="text-xs text-slate-500 mt-1">
                    Labeled &ldquo;location not verified&rdquo;
                  </span>
                </button>
              </div>
            )}
            {errors.image && <p className="text-xs text-red-700">{errors.image}</p>}

            {analysisState.status === 'loading' && (
              <div
                role="status"
                className="flex items-center gap-3 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-sm text-[#0B1B3B]"
              >
                <Loader2 className="w-4 h-4 text-[#2563EB] animate-spin shrink-0" />
                <span>Analyzing photo for civic issue details and severity...</span>
              </div>
            )}

            {analysisState.status === 'success' &&
              !analysisState.result.isCivicIssue &&
              !notCivicDismissed && (
                <div
                  role="alert"
                  className="rounded-lg border border-amber-300 bg-amber-50 p-4 space-y-2.5"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-amber-950">
                        This photo does not look like a civic issue
                      </p>
                      <p className="text-xs text-amber-900 leading-relaxed">
                        {analysisState.result.description ||
                          'No public infrastructure damage or hazard was detected in this image.'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 pl-6">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => setCameraOpen(true)}
                    >
                      Retake Photo
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setNotCivicDismissed(true)}
                    >
                      Continue Manually
                    </Button>
                  </div>
                </div>
              )}

            {analysisState.status === 'success' && analysisState.result.isCivicIssue && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-950"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium">
                    Fields pre-filled from your photo — review and edit anything before submitting.
                  </p>
                  <p className="text-xs text-emerald-800 mt-0.5">
                    Severity reason: {analysisState.result.severityReason}
                  </p>
                </div>
              </div>
            )}

            {analysisState.status === 'error' && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
              >
                <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                <span>{analysisState.message}</span>
              </div>
            )}
          </Card>

          {/* 2. Category, Department & Priority */}
          <Card padding="md" className="space-y-5">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0B1B3B]">
                02. Category, Department &amp; Priority
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Water and sewage route to HMWSSB, power lines and poles route to TGSPDCL, and
                other issues route to your selected municipal corporation.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {CATEGORY_OPTIONS.map((option) => {
                const isSelected = category === option;
                return (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setCategory(option);
                      if (errors.category) setErrors((prev) => ({ ...prev, category: undefined }));
                    }}
                    className={`h-11 px-4 rounded-lg border text-sm font-medium text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#EFF6FF] border-[#2563EB] text-[#1D4ED8]'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300'
                    }`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
            {errors.category && <p className="-mt-3 text-xs text-red-700">{errors.category}</p>}

            {/* Municipal corporation selector + live resolved department */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
              <div>
                <label htmlFor="municipal-corp" className="block text-xs font-medium text-slate-600 mb-1.5">
                  Municipal Corporation / Board
                </label>
                <select
                  id="municipal-corp"
                  value={municipalCorporation}
                  onChange={(e) => setMunicipalCorporation(e.target.value as MunicipalCorporation)}
                  className="w-full h-10 px-3.5 rounded-lg border border-slate-300 bg-white text-sm text-[#0B1B3B] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                >
                  {MUNICIPAL_CORPORATIONS.map((corp) => (
                    <option key={corp} value={corp}>
                      {corp}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-600 mb-1.5">
                  Assigned Department
                </span>
                <div className="h-10 px-3.5 rounded-lg border border-slate-200 bg-[#F8FAFC] flex items-center text-sm font-semibold text-[#0B1B3B]">
                  {assignedDepartment || 'Select a category to assign'}
                </div>
              </div>
            </div>

            <div className="space-y-4 pt-3 border-t border-slate-100">
              <div>
                <span className="block text-xs font-medium text-slate-600 mb-2">Severity Level</span>
                <div className="flex flex-wrap gap-2">
                  {SEVERITY_OPTIONS.map((sev) => {
                    const active = severity === sev;
                    return (
                      <button
                        key={sev}
                        type="button"
                        onClick={() => setSeverity(sev)}
                        className={`min-h-[44px] sm:min-h-[38px] px-3.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#0B1B3B] border-[#0B1B3B] text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {sev}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="severity-reason" className="block text-xs font-medium text-slate-600 mb-1.5">
                  Severity Reason {aiAnalyzed ? '(Editable AI note)' : '(Optional)'}
                </label>
                <input
                  id="severity-reason"
                  type="text"
                  maxLength={FIELD_LIMITS.severityReasonMax}
                  value={severityReason}
                  onChange={(e) => {
                    setSeverityReason(e.target.value);
                    if (errors.severityReason) {
                      setErrors((prev) => ({ ...prev, severityReason: undefined }));
                    }
                  }}
                  placeholder="One-line explanation for this severity level"
                  className={`w-full h-10 px-3.5 rounded-lg border text-sm text-[#0B1B3B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${
                    errors.severityReason ? 'border-red-500' : 'border-slate-300'
                  }`}
                />
                <div className="mt-1 flex items-center justify-between gap-4">
                  {errors.severityReason ? (
                    <p className="text-xs text-red-700">{errors.severityReason}</p>
                  ) : (
                    <span className="text-[11px] text-slate-400">Optional</span>
                  )}
                  <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                    {severityReason.length}/{FIELD_LIMITS.severityReasonMax}
                  </span>
                </div>
              </div>
            </div>
          </Card>

          {/* 3. Details */}
          <Card padding="md" className="space-y-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0B1B3B]">
                03. Issue Details
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Provide a clear title and concise description for dispatch crews.
              </p>
            </div>

            <div>
              <label htmlFor="issue-title" className="block text-sm font-medium text-[#0B1B3B] mb-1.5">
                Short Title
              </label>
              <input
                id="issue-title"
                type="text"
                maxLength={FIELD_LIMITS.titleMax}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
                }}
                placeholder="Describe the issue briefly"
                className={`w-full h-11 px-3.5 rounded-lg border text-sm text-[#0B1B3B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${
                  errors.title ? 'border-red-500' : 'border-slate-300'
                }`}
              />
              <div className="mt-1.5 flex items-center justify-between gap-4">
                {errors.title ? (
                  <p className="text-xs text-red-700">{errors.title}</p>
                ) : (
                  <p className="text-xs text-slate-500">
                    {FIELD_LIMITS.titleMin}–{FIELD_LIMITS.titleMax} characters
                  </p>
                )}
                <span className="text-xs text-slate-400 font-mono tabular-nums">
                  {title.length}/{FIELD_LIMITS.titleMax}
                </span>
              </div>
            </div>

            <div>
              <label htmlFor="issue-description" className="block text-sm font-medium text-[#0B1B3B] mb-1.5">
                Description
              </label>
              <textarea
                id="issue-description"
                rows={4}
                maxLength={FIELD_LIMITS.descriptionMax}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  if (errors.description) setErrors((prev) => ({ ...prev, description: undefined }));
                }}
                placeholder="Note approximate size, safety impact, and how long the issue has been present."
                className={`w-full p-3.5 rounded-lg border text-sm text-[#0B1B3B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB] resize-y ${
                  errors.description ? 'border-red-500' : 'border-slate-300'
                }`}
              />
              <div className="mt-1.5 flex items-center justify-between gap-4">
                {errors.description ? (
                  <p className="text-xs text-red-700">{errors.description}</p>
                ) : (
                  <p className="text-xs text-slate-500">
                    {FIELD_LIMITS.descriptionMin}–{FIELD_LIMITS.descriptionMax} characters
                  </p>
                )}
                <span className="text-xs text-slate-400 font-mono tabular-nums">
                  {description.length}/{FIELD_LIMITS.descriptionMax}
                </span>
              </div>
            </div>
          </Card>

          {/* 4. Location */}
          <Card padding="md" className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0B1B3B]">
                  04. Location &amp; Map Pin
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Auto-filled from in-app camera GPS, browser geolocation, or clicking directly on the map.
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleUseGeolocation}
                disabled={locating}
                className="w-full sm:w-auto"
              >
                <LocateFixed className="w-4 h-4 text-[#2563EB]" />
                {locating ? 'Detecting...' : 'Use My Location'}
              </Button>
            </div>

            {geoMessage && (
              <div
                className={`text-xs rounded-lg px-3.5 py-2.5 border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                  geoMessage.type === 'error'
                    ? 'bg-red-50 border-red-200 text-red-800'
                    : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#0B1B3B]'
                }`}
              >
                <span>{geoMessage.text}</span>
                {geoMessage.type === 'error' && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleUseGeolocation}
                    disabled={locating}
                    className="w-full sm:w-auto shrink-0"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${locating ? 'animate-spin' : ''}`} />
                    Retry Location
                  </Button>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="issue-address" className="block text-sm font-medium text-[#0B1B3B] mb-1.5">
                  Street Address or Intersection
                </label>
                <input
                  id="issue-address"
                  type="text"
                  maxLength={FIELD_LIMITS.locationMax}
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value);
                    if (errors.location) setErrors((prev) => ({ ...prev, location: undefined }));
                  }}
                  placeholder="Enter street address or intersection"
                  className={`w-full h-11 px-3.5 rounded-lg border text-sm text-[#0B1B3B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${
                    errors.location ? 'border-red-500' : 'border-slate-300'
                  }`}
                />
                <div className="mt-1 flex items-center justify-between gap-4">
                  {errors.location ? (
                    <p className="text-xs text-red-700">{errors.location}</p>
                  ) : (
                    <span className="text-[11px] text-slate-400">Required</span>
                  )}
                  <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                    {address.length}/{FIELD_LIMITS.locationMax}
                  </span>
                </div>
              </div>

              <div>
                <label htmlFor="issue-district" className="block text-sm font-medium text-[#0B1B3B] mb-1.5">
                  Ward / District
                </label>
                <input
                  id="issue-district"
                  type="text"
                  maxLength={FIELD_LIMITS.districtMax}
                  value={district}
                  onChange={(e) => {
                    setDistrict(e.target.value);
                    if (errors.district) setErrors((prev) => ({ ...prev, district: undefined }));
                  }}
                  placeholder="Central District"
                  className={`w-full h-11 px-3.5 rounded-lg border text-sm text-[#0B1B3B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${
                    errors.district ? 'border-red-500' : 'border-slate-300'
                  }`}
                />
                <div className="mt-1 flex items-center justify-between gap-4">
                  {errors.district ? (
                    <p className="text-xs text-red-700">{errors.district}</p>
                  ) : (
                    <span className="text-[11px] text-slate-400">Optional</span>
                  )}
                  <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                    {district.length}/{FIELD_LIMITS.districtMax}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-slate-500">
              <span>
                Selected pin:{' '}
                <span className="font-mono text-[#0B1B3B] tabular-nums">
                  {formatCoordinates(lat, lng)}
                </span>
              </span>
              {!hasCustomPin && (
                <span>
                  {hasLocation ? 'Centered on your location' : 'Default center — click map to move'}
                </span>
              )}
            </div>

            <IssueMap
              issues={issues}
              center={[lat, lng]}
              zoom={hasCustomPin || hasLocation ? 15 : 13}
              selectedPosition={[lat, lng]}
              selectable
              onSelectPosition={handleMapPick}
              onIssueClick={(issueId) => navigate(`/issues/${issueId}`)}
              heightClass="h-[260px] sm:h-[320px]"
            />
          </Card>

          {/* 50m Duplicate Detection Banner */}
          {duplicateMatch && (
            <div
              role="alert"
              className="bg-amber-50 border border-amber-300 rounded-xl p-5 flex flex-col sm:flex-row gap-4 items-start"
            >
              <div className="w-full sm:w-32 aspect-[4/3] rounded-lg overflow-hidden border border-amber-200 bg-white shrink-0">
                <IssueImage
                  src={duplicateMatch.issue.imageUrl}
                  alt={duplicateMatch.issue.title}
                  issueId={duplicateMatch.issue.id}
                  photoKind="before"
                  shouldFetch={Boolean(
                    duplicateMatch.issue.hasBeforePhoto && !duplicateMatch.issue.imageUrl,
                  )}
                  className="w-full h-full"
                />
              </div>

              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span className="font-semibold">
                    Similar open issue found {duplicateMatch.distanceMeters} m away
                  </span>
                  <StatusBadge status={duplicateMatch.issue.status} />
                </div>

                <p className="font-display text-base font-semibold text-[#0B1B3B]">
                  {duplicateMatch.issue.id} · {duplicateMatch.issue.title}
                </p>
                <p className="text-xs text-amber-900/90 leading-relaxed">
                  Instead of creating a duplicate {duplicateMatch.issue.category} report at this location,
                  consider upvoting the existing complaint so crews see higher community priority.
                </p>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <Button
                    type="button"
                    variant={duplicateMatch.issue.upvotedByMe ? 'navy' : 'primary'}
                    size="sm"
                    onClick={() => toggleUpvote(duplicateMatch.issue.id)}
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                    {duplicateMatch.issue.upvotedByMe ? 'Upvoted' : 'I see this too — Upvote instead'}
                    <span className="font-mono tabular-nums ml-1">
                      {duplicateMatch.issue.upvotes}
                    </span>
                  </Button>
                  <Link
                    to={`/issues/${duplicateMatch.issue.id}`}
                    className="text-xs font-semibold text-[#0B1B3B] underline hover:text-[#2563EB]"
                  >
                    View Existing Issue
                  </Link>
                </div>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={handleReset}
              disabled={isSubmitting}
              className="w-full sm:w-auto"
            >
              Clear Form
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={isSubmitting || processingImage}
              className="w-full sm:w-auto"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Submitting...
                </>
              ) : duplicateMatch ? (
                'Submit Separate Report Anyway'
              ) : (
                'Submit Report'
              )}
            </Button>
          </div>
        </form>
      </div>

      {cameraOpen && (
        <CameraCaptureModal
          onClose={() => setCameraOpen(false)}
          onCapture={handleCameraCapture}
        />
      )}
    </DashboardLayout>
  );
};
