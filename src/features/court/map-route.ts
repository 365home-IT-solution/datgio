import type { RouteResult } from "@/features/court/map-actions";

const TURN: Record<string, string> = {
  left: "Rẽ trái",
  right: "Rẽ phải",
  "slight left": "Chếch sang trái",
  "slight right": "Chếch sang phải",
  "sharp left": "Rẽ gắt sang trái",
  "sharp right": "Rẽ gắt sang phải",
  uturn: "Quay đầu",
  straight: "Đi thẳng",
};

type OsrmStep = {
  distance: number;
  name: string;
  maneuver: { type: string; modifier?: string };
};

/** Tuyến đường từ OSRM công cộng (dự phòng khi backend tắt hoặc hết lượt OpenRouteService) */
export async function fetchOsrmRoute(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
): Promise<RouteResult | null> {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson&steps=true`;
    const response = await fetch(url);
    if (!response.ok) return null;
    const data = (await response.json()) as {
      routes?: {
        distance: number;
        duration: number;
        geometry: { coordinates: [number, number][] };
        legs: { steps: OsrmStep[] }[];
      }[];
    };
    const route = data.routes?.[0];
    if (!route) return null;
    return {
      distance: route.distance,
      duration: route.duration,
      coordinates: route.geometry.coordinates,
      steps: route.legs.flatMap((leg) =>
        leg.steps.map((step) => {
          const { type, modifier } = step.maneuver;
          const base =
            type === "depart"
              ? "Bắt đầu đi"
              : type === "arrive"
                ? "Đã đến nơi"
                : type === "roundabout" || type === "rotary"
                  ? "Đi vào vòng xuyến"
                  : (modifier && TURN[modifier]) || "Đi tiếp";
          return {
            instruction: step.name ? `${base} vào ${step.name}` : base,
            name: step.name,
            distance: step.distance,
          };
        }),
      ),
    };
  } catch {
    return null;
  }
}

export const formatDistance = (meters: number) =>
  meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;

export const formatDuration = (seconds: number) => {
  const minutes = Math.max(1, Math.round(seconds / 60));
  return minutes >= 60 ? `${Math.floor(minutes / 60)} giờ ${minutes % 60} phút` : `${minutes} phút`;
};
