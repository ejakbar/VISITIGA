"use client";

import L from "leaflet";
import { useEffect } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import type { VideotronSiteDto } from "@/lib/portal-api";

function createSiteMarkerIcon(status: VideotronSiteDto["status"], active: boolean) {
  const color = status === "NORMAL" ? "#10b981" : "#ef4444";
  const ring = active ? "0 0 0 5px rgba(29,78,216,0.35)" : "0 2px 8px rgba(0,0,0,0.35)";
  return L.divIcon({
    className: "",
    html: `<div style="width:18px;height:18px;border-radius:9999px;background:${color};border:2.5px solid #ffffff;box-shadow:${ring};"></div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}

function FocusSelectedSite({ site }: { site: VideotronSiteDto | null }) {
  const map = useMap();
  useEffect(() => {
    if (!site) return;
    map.flyTo([site.latitude, site.longitude], Math.max(map.getZoom(), 6), {
      duration: 0.6,
    });
  }, [site, map]);
  return null;
}

function AutoResizeMap() {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    if (typeof ResizeObserver === "undefined") {
      map.invalidateSize();
      return;
    }
    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [map]);
  return null;
}

export default function NocIndonesiaMap({
  sites,
  selectedSite,
  onSelectSite,
}: {
  sites: VideotronSiteDto[];
  selectedSite: VideotronSiteDto | null;
  onSelectSite: (site: VideotronSiteDto) => void;
}) {
  return (
    <MapContainer
      center={[-2.5, 118.0]}
      zoom={5}
      scrollWheelZoom
      className="h-full w-full rounded-xl z-0"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FocusSelectedSite site={selectedSite} />
      <AutoResizeMap />
      {sites.map((site) => (
        <Marker
          key={site.id}
          position={[site.latitude, site.longitude]}
          icon={createSiteMarkerIcon(
            site.status,
            selectedSite?.id === site.id,
          )}
          eventHandlers={{
            click: () => onSelectSite(site),
          }}
        >
          <Popup>
            <div className="space-y-1 text-xs">
              <p className="font-bold text-[#141c27]">{site.name}</p>
              <p className="text-[11px] text-slate-600">{site.location}</p>
              <p className="font-mono text-[10px] font-bold">
                {site.status}
              </p>
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
