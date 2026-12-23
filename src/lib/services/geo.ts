/** Province centres for a rough "is the shop where they said it is" check. */
export const PROVINCES: { name: string; lat: number; lng: number; radiusKm: number }[] = [
  { name: "Phnom Penh", lat: 11.5564, lng: 104.9282, radiusKm: 25 },
  { name: "Banteay Meanchey", lat: 13.75, lng: 102.99, radiusKm: 70 },
  { name: "Battambang", lat: 13.0957, lng: 103.2022, radiusKm: 80 },
  { name: "Kampong Cham", lat: 11.9924, lng: 105.4645, radiusKm: 60 },
  { name: "Kampong Chhnang", lat: 12.25, lng: 104.6667, radiusKm: 60 },
  { name: "Kampong Speu", lat: 11.4533, lng: 104.5206, radiusKm: 70 },
  { name: "Kampong Thom", lat: 12.7111, lng: 104.8887, radiusKm: 80 },
  { name: "Kampot", lat: 10.6104, lng: 104.1815, radiusKm: 60 },
  { name: "Kandal", lat: 11.4833, lng: 104.95, radiusKm: 50 },
  { name: "Kep", lat: 10.4829, lng: 104.3167, radiusKm: 20 },
  { name: "Koh Kong", lat: 11.6153, lng: 102.9838, radiusKm: 90 },
  { name: "Kratie", lat: 12.4881, lng: 106.0188, radiusKm: 90 },
  { name: "Mondulkiri", lat: 12.4558, lng: 107.1881, radiusKm: 100 },
  { name: "Oddar Meanchey", lat: 14.1818, lng: 103.5, radiusKm: 70 },
  { name: "Pailin", lat: 12.8489, lng: 102.6093, radiusKm: 30 },
  { name: "Preah Sihanouk", lat: 10.6253, lng: 103.5234, radiusKm: 50 },
  { name: "Preah Vihear", lat: 13.8, lng: 104.98, radiusKm: 100 },
  { name: "Prey Veng", lat: 11.4868, lng: 105.3253, radiusKm: 60 },
  { name: "Pursat", lat: 12.5388, lng: 103.9192, radiusKm: 90 },
  { name: "Ratanakiri", lat: 13.7394, lng: 106.9873, radiusKm: 90 },
  { name: "Siem Reap", lat: 13.3633, lng: 103.856, radiusKm: 70 },
  { name: "Stung Treng", lat: 13.5259, lng: 105.9683, radiusKm: 90 },
  { name: "Svay Rieng", lat: 11.0879, lng: 105.7993, radiusKm: 50 },
  { name: "Takeo", lat: 10.9908, lng: 104.785, radiusKm: 60 },
  { name: "Tboung Khmum", lat: 11.92, lng: 105.67, radiusKm: 60 },
];

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function inCambodia(lat: number, lng: number) {
  return lat > 9.9 && lat < 14.75 && lng > 102.3 && lng < 107.7;
}
