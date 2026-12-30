import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { MapPin } from 'lucide-react';
import { Issue, IssueStatus } from '../../types/civic';
import { DEFAULT_MAP_CENTER } from '../../data/catalog';

const STATUS_PIN_COLORS: Record<IssueStatus, { fill: string; stroke: string; label: string }> = {
  [IssueStatus.PENDING]: { fill: '#DC2626', stroke: '#7F1D1D', label: 'Pending' },
  [IssueStatus.IN_PROGRESS]: { fill: '#EAB308', stroke: '#854D0E', label: 'In Progress' },
  [IssueStatus.RESOLVED]: { fill: '#16A34A', stroke: '#14532D', label: 'Completed' },
};

function createPinIcon(fill: string, stroke: string, size = 30): L.DivIcon {
  const height = Math.round(size * 1.25);
  return L.divIcon({
    className: 'civiclens-map-pin',
    html: `<svg width="${size}" height="${height}" viewBox="0 0 28 35" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:block;filter:drop-shadow(0 2px 3px rgba(11,27,59,0.28));">
      <path d="M14 1.5C7.09644 1.5 1.5 7.09644 1.5 14C1.5 23.1 14 33.2 14 33.2C14 33.2 26.5 23.1 26.5 14C26.5 7.09644 20.9036 1.5 14 1.5Z" fill="${fill}" stroke="${stroke}" stroke-width="2"/>
      <circle cx="14" cy="14" r="4.8" fill="#FFFFFF"/>
    </svg>`,
    iconSize: [size, height],
    iconAnchor: [size / 2, height - 2],
    popupAnchor: [0, -(height - 4)],
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface IssueMapProps {
  issues: Issue[];
  heightClass?: string;
  center?: [number, number];
  zoom?: number;
  selectedPosition?: [number, number] | null;
  selectable?: boolean;
  onSelectPosition?: (lat: number, lng: number) => void;
  onIssueClick?: (issueId: string) => void;
  showLegend?: boolean;
  fitBounds?: boolean;
  emptyMessage?: string;
  className?: string;
}

export const IssueMap: React.FC<IssueMapProps> = ({
  issues,
  heightClass = 'h-[260px] sm:h-[360px]',
  center = DEFAULT_MAP_CENTER,
  zoom = 13,
  selectedPosition = null,
  selectable = false,
  onSelectPosition,
  onIssueClick,
  showLegend = true,
  fitBounds = false,
  emptyMessage = 'No issues mapped yet. Pins will appear here once reports are submitted.',
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const pickerMarkerRef = useRef<L.Marker | null>(null);
  const onSelectPositionRef = useRef(onSelectPosition);
  const onIssueClickRef = useRef(onIssueClick);

  onSelectPositionRef.current = onSelectPosition;
  onIssueClickRef.current = onIssueClick;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const isTouchDevice =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(pointer: coarse)').matches;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      scrollWheelZoom: !isTouchDevice,
      dragging: true,
      tapHold: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const markersLayer = L.layerGroup().addTo(map);
    mapRef.current = map;
    markersLayerRef.current = markersLayer;

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    const handleResize = () => {
      map.invalidateSize();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', handleResize);
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
      pickerMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleMapClick = (event: L.LeafletMouseEvent) => {
      if (selectable && onSelectPositionRef.current) {
        onSelectPositionRef.current(event.latlng.lat, event.latlng.lng);
      }
    };

    map.on('click', handleMapClick);
    map.getContainer().style.cursor = selectable ? 'crosshair' : '';

    return () => {
      map.off('click', handleMapClick);
    };
  }, [selectable]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!fitBounds || issues.length === 0) {
      map.setView(center, zoom, { animate: true });
    }
  }, [center[0], center[1], zoom, fitBounds, issues.length]);

  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const boundsPoints: [number, number][] = [];

    for (const issue of issues) {
      if (!Number.isFinite(issue.lat) || !Number.isFinite(issue.lng)) continue;
      const style = STATUS_PIN_COLORS[issue.status];
      const marker = L.marker([issue.lat, issue.lng], {
        icon: createPinIcon(style.fill, style.stroke),
        title: `${issue.id}: ${issue.title} (${style.label})`,
      });

      const buttonHtml = onIssueClickRef.current
        ? `<button type="button" data-issue-id="${escapeHtml(issue.id)}" style="margin-top:8px;display:inline-flex;align-items:center;min-height:38px;padding:6px 12px;border-radius:6px;background:#2563EB;color:#FFFFFF;font-size:12px;font-weight:500;border:none;cursor:pointer;">View Details</button>`
        : '';

      marker.bindPopup(
        `<div style="min-width:175px;max-width:240px;font-family:'Public Sans',system-ui,sans-serif;">
          <div style="font-size:11px;color:#64748B;margin-bottom:3px;">${escapeHtml(issue.id)} · ${escapeHtml(issue.category)}</div>
          <div style="font-size:13px;font-weight:600;color:#0B1B3B;line-height:1.3;margin-bottom:4px;word-break:break-word;">${escapeHtml(issue.title)}</div>
          <div style="display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:600;color:#0B1B3B;">
            <span style="width:8px;height:8px;border-radius:999px;background:${style.fill};display:inline-block;"></span>
            ${escapeHtml(style.label)}
          </div>
          ${buttonHtml}
        </div>`,
      );

      marker.on('popupopen', (popupEvent) => {
        const el = popupEvent.popup.getElement();
        const btn = el?.querySelector<HTMLButtonElement>('[data-issue-id]');
        if (btn && onIssueClickRef.current) {
          btn.onclick = () => {
            onIssueClickRef.current?.(issue.id);
          };
        }
      });

      marker.addTo(layer);
      boundsPoints.push([issue.lat, issue.lng]);
    }

    if (fitBounds && boundsPoints.length > 0) {
      if (boundsPoints.length === 1) {
        map.setView(boundsPoints[0], Math.max(zoom, 15));
      } else {
        const bounds = L.latLngBounds(boundsPoints);
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
      }
    }
  }, [issues, fitBounds, zoom]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!selectedPosition) {
      if (pickerMarkerRef.current) {
        pickerMarkerRef.current.remove();
        pickerMarkerRef.current = null;
      }
      return;
    }

    if (!pickerMarkerRef.current) {
      const marker = L.marker(selectedPosition, {
        icon: createPinIcon('#2563EB', '#0B1B3B', 34),
        draggable: selectable,
        title: 'New report location',
        zIndexOffset: 1000,
      }).addTo(map);

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        onSelectPositionRef.current?.(pos.lat, pos.lng);
      });

      pickerMarkerRef.current = marker;
    } else {
      pickerMarkerRef.current.setLatLng(selectedPosition);
    }
  }, [selectedPosition, selectable]);

  const showEmptyNotice = !selectable && issues.length === 0;

  return (
    <div className={`rounded-xl overflow-hidden border border-slate-200 bg-white relative z-0 ${className}`}>
      <div className="relative isolate">
        <div ref={containerRef} className={`w-full ${heightClass} z-0`} />
        {showEmptyNotice && (
          <div className="pointer-events-none absolute inset-x-3 bottom-3 z-[30] flex justify-center">
            <div className="inline-flex items-start sm:items-center gap-2 rounded-lg bg-white/95 border border-slate-200 shadow-sm px-3 py-2 text-xs text-slate-700 max-w-full">
              <MapPin className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5 sm:mt-0" strokeWidth={1.8} />
              <span className="leading-snug">{emptyMessage}</span>
            </div>
          </div>
        )}
      </div>

      {showLegend && (
        <div className="px-3.5 sm:px-4 py-2.5 border-t border-slate-200 bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]" aria-hidden="true" />
              Pending
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-2.5 h-2.5 rounded-full bg-[#EAB308]" aria-hidden="true" />
              In Progress
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-2.5 h-2.5 rounded-full bg-[#16A34A]" aria-hidden="true" />
              Completed
            </span>
            {selectable && (
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB]" aria-hidden="true" />
                Your new pin
              </span>
            )}
          </div>
          <span className="text-slate-500 tabular-nums whitespace-nowrap">
            {issues.length} {issues.length === 1 ? 'pin' : 'pins'} mapped
          </span>
        </div>
      )}
    </div>
  );
};
