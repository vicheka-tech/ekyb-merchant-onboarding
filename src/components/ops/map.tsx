"use client";
import "leaflet/dist/leaflet.css";
import { MapContainer, TileLayer, CircleMarker, Circle, Tooltip } from "react-leaflet";

export default function ShopMap({ lat, lng, accuracy, province }: { lat: number; lng: number; accuracy?: number; province?: { name: string; lat: number; lng: number; radiusKm: number } | null }) {
  return (
    <MapContainer center={[lat, lng]} zoom={province ? 9 : 14} scrollWheelZoom={false} className="h-64 w-full rounded-xl" attributionControl>
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap contributors" />
      {province && (
        <Circle center={[province.lat, province.lng]} radius={province.radiusKm * 1000} pathOptions={{ color: "#2f5bd8", weight: 1.5, fillOpacity: 0.06, dashArray: "4 4" }}>
          <Tooltip>{province.name} (where the merchant said the shop is)</Tooltip>
        </Circle>
      )}
      {accuracy && <Circle center={[lat, lng]} radius={accuracy} pathOptions={{ color: "#e1232e", weight: 1, fillOpacity: 0.15 }} />}
      <CircleMarker center={[lat, lng]} radius={8} pathOptions={{ color: "#fff", weight: 3, fillColor: "#e1232e", fillOpacity: 1 }}>
        <Tooltip permanent direction="top" offset={[0, -8]}>Shop photo taken here</Tooltip>
      </CircleMarker>
    </MapContainer>
  );
}
