"use client";

import React, { useEffect } from "react";
import L from "leaflet";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";

function createDivBadge(color: string, label: string) {
  return L.divIcon({
    className: "custom-leaflet-badge",
    html: `<div style="background:${color};color:white;padding:4px 10px;border-radius:9999px;font-weight:700;font-size:11px;border:2px solid white;box-shadow:0 4px 12px rgba(0,0,0,0.3);white-space:nowrap;">${label}</div>`,
    iconSize: [90, 28],
    iconAnchor: [45, 14],
  });
}

function Recenter({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], map.getZoom(), { animate: true });
  }, [lat, lng, map]);
  return null;
}

export default function LiveBusMapInner({
  busLat,
  busLng,
  busNumber,
  routeName,
  speedKmh,
  updatedAt,
  campusLat,
  campusLng,
  schoolName,
}: {
  busLat: number;
  busLng: number;
  busNumber: string;
  routeName: string;
  speedKmh: number;
  updatedAt: string;
  campusLat: number;
  campusLng: number;
  schoolName: string;
}) {
  return (
    <div className="w-full h-72 sm:h-80 rounded-2xl overflow-hidden border border-white/70 shadow-lg relative z-0">
      <MapContainer
        center={[busLat, busLng]}
        zoom={13}
        scrollWheelZoom={false}
        className="w-full h-full"
      >
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Recenter lat={busLat} lng={busLng} />
        <Marker
          position={[busLat, busLng]}
          icon={createDivBadge("#059669", `🚌 ${busNumber}`)}
        >
          <Popup>
            <div className="text-xs space-y-1">
              <p className="font-bold text-slate-900">{busNumber}</p>
              <p className="text-slate-600">{routeName}</p>
              <p className="text-emerald-700 font-semibold">
                Speed: {speedKmh} km/h
              </p>
              <p className="text-slate-400">
                Updated: {new Date(updatedAt).toLocaleTimeString()}
              </p>
            </div>
          </Popup>
        </Marker>

        <Marker
          position={[campusLat, campusLng]}
          icon={createDivBadge("#4338ca", "🏫 School")}
        >
          <Popup>
            <div className="text-xs font-semibold text-slate-800">
              {schoolName} Campus
            </div>
          </Popup>
        </Marker>
      </MapContainer>
    </div>
  );
}
