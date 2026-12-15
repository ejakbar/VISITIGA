"use client";

import { useEffect } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";

const HQ_COORDS: [number, number] = [-6.9102766, 107.6589753];

function AutoResizeHqMap() {
  const map = useMap();

  useEffect(() => {
    const timer = window.setTimeout(() => map.invalidateSize(), 150);
    const container = map.getContainer();
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [map]);

  return null;
}

export default function HqLeafletMap() {
  useEffect(() => {
    // Pastikan marker default Leaflet tampil rapi di bundler Next.js
    const DefaultIcon = L.divIcon({
      className: "visitiga-hq-pin",
      html: `<div style="width:20px;height:20px;border-radius:9999px;background:#f25f22;border:3px solid #ffffff;box-shadow:0 4px 10px rgba(0,0,0,0.35);"></div>`,
      iconSize: [20, 20],
      iconAnchor: [10, 10],
    });
    L.Marker.prototype.options.icon = DefaultIcon;
  }, []);

  return (
    <div className="relative min-h-[220px] w-full flex-1 overflow-hidden rounded-lg border border-[#e4e7ec]">
      <MapContainer
        center={HQ_COORDS}
        zoom={17}
        scrollWheelZoom={false}
        className="absolute inset-0 z-0 h-full w-full"
      >
        <AutoResizeHqMap />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Marker position={HQ_COORDS}>
          <Popup>
            <strong>PT Visi Tiga Media — HQ &amp; Lab QC</strong>
            <br />
            Jl. Setra Dago Bar. No.9, Antapani Kulon, Kec. Antapani, Kota Bandung, Jawa Barat 40291
          </Popup>
        </Marker>
      </MapContainer>
    </div>
  );
}
