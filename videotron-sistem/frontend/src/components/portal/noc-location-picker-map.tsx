"use client";

import L from "leaflet";
import { useEffect, useMemo } from "react";
import {
  MapContainer,
  Marker,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";

function createPickerPinIcon() {
  return L.divIcon({
    className: "",
    html: `<div style="position:relative;width:26px;height:26px;display:flex;align-items:center;justify-content:center;">
      <span style="position:absolute;inset:0;border-radius:9999px;background:rgba(242,95,34,0.28);"></span>
      <span style="width:16px;height:16px;border-radius:9999px;background:#f25f22;border:3px solid #ffffff;box-shadow:0 3px 10px rgba(0,0,0,0.4);"></span>
    </div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

function MapViewUpdater({
  latitude,
  longitude,
  zoom,
}: {
  latitude: number;
  longitude: number;
  zoom: number;
}) {
  const map = useMap();

  useEffect(() => {
    map.flyTo([latitude, longitude], Math.max(map.getZoom(), zoom), {
      duration: 0.55,
    });
  }, [latitude, longitude, zoom, map]);

  return null;
}

function MapClickHandler({
  onPick,
}: {
  onPick: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(e) {
      onPick(
        Number(e.latlng.lat.toFixed(6)),
        Number(e.latlng.lng.toFixed(6)),
      );
    },
  });
  return null;
}

export default function NocLocationPickerMap({
  latitude,
  longitude,
  zoom = 13,
  onChange,
}: {
  latitude: number;
  longitude: number;
  zoom?: number;
  onChange: (lat: number, lng: number) => void;
}) {
  const pinIcon = useMemo(() => createPickerPinIcon(), []);

  return (
    <MapContainer
      center={[latitude, longitude]}
      zoom={zoom}
      scrollWheelZoom
      className="z-0 h-full w-full rounded-xl"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <MapViewUpdater latitude={latitude} longitude={longitude} zoom={zoom} />
      <MapClickHandler onPick={onChange} />
      <Marker
        position={[latitude, longitude]}
        icon={pinIcon}
        draggable
        eventHandlers={{
          dragend(e) {
            const marker = e.target as L.Marker;
            const pos = marker.getLatLng();
            onChange(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
          },
        }}
      />
    </MapContainer>
  );
}
