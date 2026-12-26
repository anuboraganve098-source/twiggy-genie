import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

type Point = [number, number];
type Props = { from: Point; to: Point; createdAt: string; etaMinutes: number };

const pin = (emoji: string) =>
  L.divIcon({ html: emoji, className: "map-pin", iconSize: [32, 32], iconAnchor: [16, 16] });

// Simulated tracking: the rider's position is worked out from the order time, not GPS.
export default function TrackMap({ from, to, createdAt, etaMinutes }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const rider = useRef<L.Marker | null>(null);
  const [demo, setDemo] = useState<number | null>(null);

  const [fromLat, fromLng] = from;
  const [toLat, toLng] = to;

  useEffect(() => {
    const a: Point = [fromLat, fromLng];
    const b: Point = [toLat, toLng];
    const map = L.map(box.current!, { scrollWheelZoom: false });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(map);
    L.marker(a, { icon: pin("🍽️") }).addTo(map);
    L.marker(b, { icon: pin("🏠") }).addTo(map);
    L.polyline([a, b], { color: "#e23744", dashArray: "8 8" }).addTo(map);
    rider.current = L.marker(a, { icon: pin("🛵"), zIndexOffset: 500 }).addTo(map);
    map.fitBounds([a, b], { padding: [40, 40] });
    return () => {
      map.remove();
    };
  }, [fromLat, fromLng, toLat, toLng]);

  useEffect(() => {
    const move = () => {
      const ratio = (Date.now() - new Date(createdAt).getTime()) / 60000 / Math.max(etaMinutes, 1);
      // The rider leaves the restaurant at 60% of the ETA ("On the way").
      const p = demo ?? Math.min(1, Math.max(0, (ratio - 0.6) / 0.4));
      rider.current?.setLatLng([fromLat + (toLat - fromLat) * p, fromLng + (toLng - fromLng) * p]);
    };
    move();
    const timer = setInterval(move, 1000);
    return () => clearInterval(timer);
  }, [demo, createdAt, etaMinutes, fromLat, fromLng, toLat, toLng]);

  useEffect(() => {
    if (demo === null) return;
    const timer = setTimeout(() => setDemo(demo >= 1 ? null : Math.min(1, demo + 0.02)), 200);
    return () => clearTimeout(timer);
  }, [demo]);

  return (
    <div className="track-map-wrap">
      <div ref={box} className="track-map" />
      <button type="button" className="link-btn" onClick={() => setDemo(0)} disabled={demo !== null}>
        ▶ Preview the ride (demo)
      </button>
    </div>
  );
}
