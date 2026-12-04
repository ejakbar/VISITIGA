"use client";

import { useEffect } from "react";
import { MapContainer, Marker, Popup, TileLayer } from "react-leaflet";
import L from "leaflet";

const HQ_COORDS: [number, number] = [-6.9147, 107.6582];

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
    <div className="h-[200px] w-full overflow-hidden rounded-lg border border-[#e4e7ec]">
      <MapContainer
        center={HQ_COORDS}
        zoom={15}
        scrollWheelZoom={false}
        className="h-full w-full z-0"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Marker position={HQ_COORDS}>
          <Popup>
            <strong>PT Visi Tiga Media — HQ &amp; Lab QC</strong>
            <br />
            Jl. Setra Dago Barat No.9 Antapani, Bandung
          </Popup>
        </Marker>
      </MapContainer>
    </div>
  );
}
