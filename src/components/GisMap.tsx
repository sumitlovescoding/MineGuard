import outline from '../data/outline.json';
import { useState } from 'react';
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Incident, MineSite, OperationalZone } from '../types/models';
import { cn } from '../utils/format';

interface GisMapProps {
  mines: MineSite[];
  zones?: OperationalZone[];
  incidents: Incident[];
  showMines?: boolean;
  showIncidents?: boolean;
  showRiskZones?: boolean;
  selectedMineId?: string;
  heightClass?: string;
  onSelectMine?: (mineId: string) => void;
  onSelectIncident?: (incidentId: string) => void;
}

export function GisMap({
  mines,
  zones = [],
  incidents,
  showMines = true,
  showIncidents = true,
  showRiskZones = true,
  selectedMineId,
  heightClass = 'h-[420px]',
  onSelectMine,
  onSelectIncident,
}: GisMapProps) {
  const [fallback, setFallback] = useState(!navigator.onLine);
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [22.2, 84.0],
      zoom: 5,
      zoomControl: false,
      attributionControl: true,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const backdrop = L.geoJSON(outline as GeoJSON.GeoJsonObject, {
      interactive: false,
      style: { color: '#999589', weight: 1.4, fillColor: '#e9e6d9', fillOpacity: 1 },
    }).addTo(map);
    const grid = L.layerGroup().addTo(map);
    for (let x = 65; x < 100; x++)
      L.polyline(
        [
          [5, x],
          [40, x],
        ],
        { weight: 1, opacity: 0.14, interactive: false, color: '#605d52' },
      ).addTo(grid);
    for (let y = 5; y <= 40; y++)
      L.polyline(
        [
          [y, 65],
          [y, 100],
        ],
        { weight: 1, opacity: 0.14, interactive: false, color: '#605d52' },
      ).addTo(grid);
    for (const [lat, lng, name] of [
      [21.35, 86.4, 'Odisha'],
      [20.8, 81.4, 'Chhattisgarh'],
      [18.3, 84.9, 'Bay of Bengal'],
      [24.6, 84.6, 'Jharkhand'],
      [18.3, 78.4, 'Telangana'],
    ] as const)
      L.marker([lat, lng], {
        interactive: false,
        icon: L.divIcon({ html: name, className: 'region', iconSize: [110, 18] }),
      }).addTo(grid);
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      className: 'mineguard-map-tiles',
      maxZoom: 18,
    });
    const offline = () => {
      tiles.remove();
      backdrop.addTo(map);
      grid.addTo(map);
      setFallback(true);
    };
    const online = () => {
      tiles.addTo(map);
    };
    tiles.on('tileload', () => {
      if (map.hasLayer(tiles)) {
        backdrop.remove();
        grid.remove();
        setFallback(false);
      }
    });
    tiles.on('tileerror', offline);
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    if (navigator.onLine) online();
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(containerRef.current);
    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      observer.disconnect();
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (showRiskZones) {
      zones
        .filter((z) => z.riskTier === 'Critical' || z.riskTier === 'Elevated')
        .forEach((zone) => {
          const isCrit = zone.riskTier === 'Critical';
          L.circle([zone.lat, zone.lng], {
            radius: isCrit ? 960 : 620,
            color: isCrit ? '#B93832' : '#E65C28',
            weight: 1,
            fillColor: isCrit ? '#B93832' : '#E65C28',
            fillOpacity: isCrit ? 0.14 : 0.08,
            dashArray: isCrit ? undefined : '4 4',
          })
            .addTo(group)
            .bindPopup(
              '<div style="padding:15px"><b>' +
                zone.name +
                '</b><br>' +
                zone.riskTier +
                ' · ' +
                zone.lat +
                ', ' +
                zone.lng +
                '</div>',
            );
        });
    }

    if (showMines) {
      mines.forEach((mine) => {
        const activeCount = incidents.filter(
          (i) => !i.isDraft && i.mineId === mine.id && i.status !== 'Closed' && i.status !== 'Resolved',
        ).length;
        const isSelected = selectedMineId === mine.id;
        const statusColor =
          mine.status === 'Restricted Zone'
            ? '#B93832'
            : mine.status === 'Elevated Watch'
              ? '#E65C28'
              : '#46644D';

        const html = `
          <div style="display:flex;align-items:center;gap:6px;width:max-content;transform:translate(${mine.id === 'mine-jhr' ? '-100%' : '0'},-100%);cursor:pointer;">
            <div style="
              width:${isSelected ? 30 : 24}px;
              height:${isSelected ? 30 : 24}px;
              background:#20221F;
              border:2px solid ${statusColor};
              display:flex;
              align-items:center;
              justify-content:center;
              color:#FAF9F6;
              font-family:'IBM Plex Mono',monospace;
              font-size:10px;
              font-weight:600;
              box-shadow:0 4px 12px rgba(32,34,31,0.3);
            ">${activeCount}</div>
            <div style="
              background:#FAF9F6;
              border:1px solid rgba(32,34,31,0.22);
              padding:2px 6px;
              font-family:'IBM Plex Mono',monospace;
              font-size:10px;
              font-weight:600;
              letter-spacing:0.06em;
              color:#20221F;
              white-space:nowrap;
            ">${mine.code}</div>
          </div>`;

        const icon = L.divIcon({ html, className: '', iconSize: [0, 0] });
        const marker = L.marker([mine.lat, mine.lng], { icon }).addTo(group);

        const popupEl = document.createElement('div');
        popupEl.innerHTML = `
          <div style="padding:12px 14px;">
            <div style="font-family:'IBM Plex Mono',monospace;font-size:9px;letter-spacing:0.16em;text-transform:uppercase;color:${statusColor};font-weight:600;">
              ${mine.code} · ${mine.status}
            </div>
            <div style="font-family:'Barlow Condensed',sans-serif;font-size:20px;font-weight:700;text-transform:uppercase;margin-top:2px;color:#20221F;">
              ${mine.name}
            </div>
            <div style="font-size:11px;color:#635E53;margin-top:2px;">${mine.region}, ${mine.state} · ${mine.type}<br/>${mine.lat}, ${mine.lng}</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px;padding-top:8px;border-top:1px solid rgba(32,34,31,0.12);font-family:'IBM Plex Mono',monospace;font-size:10px;">
              <div><div style="color:#8F887A;">RATING</div><div style="font-weight:600;font-size:13px;">${mine.safetyRating}/100</div></div>
              <div><div style="color:#8F887A;">ACTIVE INC</div><div style="font-weight:600;font-size:13px;color:${activeCount > 0 ? '#B93832' : '#46644D'};">${activeCount}</div></div>
            </div>
          </div>`;
        if (onSelectMine) {
          const btn = document.createElement('button');
          btn.textContent = 'Inspect Site';
          btn.style.cssText =
            'width:100%;background:#20221F;color:#FAF9F6;border:none;padding:8px;font-family:"IBM Plex Mono",monospace;font-size:10px;letter-spacing:0.12em;text-transform:uppercase;cursor:pointer;';
          btn.onclick = () => onSelectMine(mine.id);
          popupEl.appendChild(btn);
        }
        marker.bindPopup(popupEl);
      });
    }

    if (showIncidents) {
      incidents
        .filter((i) => !i.isDraft && i.status !== 'Closed' && i.status !== 'Resolved')
        .forEach((inc, idx) => {
          const color =
            inc.severity === 'critical'
              ? '#B93832'
              : inc.severity === 'high'
                ? '#E65C28'
                : inc.severity === 'medium'
                  ? '#B88428'
                  : '#46644D';
          const jLat = inc.lat,
            jLng = inc.lng;
          const marker = L.circleMarker([jLat, jLng], {
            radius: inc.severity === 'critical' ? 7 : 5,
            color: '#FAF9F6',
            weight: 1.5,
            fillColor: color,
            fillOpacity: 0.92,
          }).addTo(group);

          const popupEl = document.createElement('div');
          popupEl.innerHTML = `
            <div style="padding:12px 14px;">
              <div style="font-family:'IBM Plex Mono',monospace;font-size:9px;letter-spacing:0.14em;text-transform:uppercase;color:${color};font-weight:600;">
                ${inc.referenceCode} · ${inc.severity}
              </div>
              <div style="font-size:12px;font-weight:700;color:#20221F;margin-top:4px;line-height:1.3;">
                ${inc.title.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}
              </div>
              <div style="font-family:'IBM Plex Mono',monospace;font-size:10px;color:#635E53;margin-top:6px;">
                ${inc.category} · ${inc.status}<br/>${inc.lat.toFixed(5)}, ${inc.lng.toFixed(5)}
              </div>
            </div>`;
          if (onSelectIncident) {
            const btn = document.createElement('button');
            btn.textContent = 'Open Incident';
            btn.style.cssText =
              'width:100%;background:#E65C28;color:#FAF9F6;border:none;padding:7px;font-family:"IBM Plex Mono",monospace;font-size:10px;letter-spacing:0.12em;text-transform:uppercase;cursor:pointer;';
            btn.onclick = () => onSelectIncident(inc.id);
            popupEl.appendChild(btn);
          }
          marker.bindPopup(popupEl);
        });
    }
  }, [
    mines,
    zones,
    incidents,
    showMines,
    showIncidents,
    showRiskZones,
    selectedMineId,
    onSelectMine,
    onSelectIncident,
  ]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const m = mines.find((m) => m.id === selectedMineId);
    if (m) map.setView([m.lat, m.lng], 14, { animate: false });
    else
      map.fitBounds(
        [
          [17.45, 80.5],
          [23.85, 87.3],
        ],
        { padding: [50, 52], animate: false },
      );
  }, [selectedMineId]);
  return (
    <div
      className={cn(
        'relative isolate w-full overflow-hidden border border-carbon/15 bg-limestone-200',
        heightClass,
      )}
    >
      {fallback && (
        <div className="absolute bottom-5 left-2 z-[400] caption bg-paper p-1">
          Offline outline · Natural Earth
        </div>
      )}
      <div ref={containerRef} className="w-full h-full" />
      <div className="pointer-events-none absolute top-3 left-3 z-[400] bg-paper/95 border border-carbon/20 px-2.5 py-1.5 flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.12em] text-carbon">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 bg-critical inline-block rounded-full" /> Critical
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 bg-ember inline-block rounded-full" /> High
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 bg-ochre inline-block rounded-full" /> Medium
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 bg-forest inline-block rounded-full" /> Low
        </span>
      </div>
    </div>
  );
}
