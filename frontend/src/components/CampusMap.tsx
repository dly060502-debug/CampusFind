import { useEffect } from "react";
import L from "leaflet";
import {
  CircleMarker,
  ImageOverlay,
  MapContainer,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { CAMPUS_POIS, MAP_BOUNDS } from "@/lib/constants";
import type { Poi } from "@/types";

const MAP_BOUNDS_EXPRESSION: L.LatLngBoundsExpression = [
  [0, 0],
  [MAP_BOUNDS.height, MAP_BOUNDS.width],
];

export function toMapPoint(lat: number, lng: number): [number, number] {
  const x = ((lng - MAP_BOUNDS.minLng) / (MAP_BOUNDS.maxLng - MAP_BOUNDS.minLng)) * MAP_BOUNDS.width;
  const y = ((MAP_BOUNDS.maxLat - lat) / (MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat)) * MAP_BOUNDS.height;
  return [y, x];
}

export function fromMapPoint(y: number, x: number): { lat: number; lng: number } {
  const lng = MAP_BOUNDS.minLng + (x / MAP_BOUNDS.width) * (MAP_BOUNDS.maxLng - MAP_BOUNDS.minLng);
  const lat = MAP_BOUNDS.maxLat - (y / MAP_BOUNDS.height) * (MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat);
  return {
    lat: Number(lat.toFixed(5)),
    lng: Number(lng.toFixed(5)),
  };
}

function FitBounds() {
  const map = useMap();
  useEffect(() => {
    map.fitBounds(MAP_BOUNDS_EXPRESSION, { padding: [10, 10], animate: false });
  }, [map]);
  return null;
}

function ClickPicker({
  enabled,
  onPick,
}: {
  enabled: boolean;
  onPick?: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(event) {
      if (!enabled || !onPick) return;
      const point = fromMapPoint(event.latlng.lat, event.latlng.lng);
      onPick(point.lat, point.lng);
    },
  });
  return null;
}

export function CampusMap({
  selected,
  onSelect,
  picker = false,
  staticLabel,
  className,
}: {
  selected?: { lat: number; lng: number; name?: string };
  onSelect?: (lat: number, lng: number, name?: string) => void;
  picker?: boolean;
  staticLabel?: string;
  className?: string;
}) {
  const selectedPoint = selected ? toMapPoint(selected.lat, selected.lng) : null;

  return (
    <figure className={className}>
      <div className="h-full w-full overflow-hidden rounded-xl border border-border">
        <MapContainer
          crs={L.CRS.Simple}
          center={[MAP_BOUNDS.height / 2, MAP_BOUNDS.width / 2]}
          zoom={-1.2}
          minZoom={-4}
          maxZoom={1}
          zoomSnap={0.25}
          zoomControl={false}
          attributionControl={false}
          dragging={false}
          doubleClickZoom={false}
          scrollWheelZoom={false}
          touchZoom={false}
          className="aspect-[12/7] w-full"
          aria-label="校园示意地图"
        >
          <ImageOverlay url="/campus-map.svg" bounds={MAP_BOUNDS_EXPRESSION} opacity={1} />
          <FitBounds />
          <ClickPicker
            enabled={picker}
            onPick={(lat, lng) => onSelect?.(lat, lng, "地图自选位置")}
          />
          {picker
            ? CAMPUS_POIS.map((poi: Poi) => (
                <CircleMarker
                  key={poi.name}
                  center={toMapPoint(poi.lat, poi.lng)}
                  radius={selected?.name === poi.name ? 9 : 4.5}
                  pathOptions={{
                    color: "#ffffff",
                    weight: selected?.name === poi.name ? 2.5 : 1.5,
                    fillColor: selected?.name === poi.name ? "#2563EB" : "#0f766e",
                    fillOpacity: selected?.name === poi.name ? 1 : 0.72,
                  }}
                  eventHandlers={{
                    click: () => onSelect?.(poi.lat, poi.lng, poi.name),
                  }}
                >
                  <Tooltip direction="top" offset={[0, -6]} opacity={0.95}>
                    {poi.name}
                  </Tooltip>
                </CircleMarker>
              ))
            : null}
          {selectedPoint ? (
            <CircleMarker
              center={selectedPoint}
              radius={11}
              pathOptions={{
                color: "#ffffff",
                weight: 3,
                fillColor: "#2563EB",
                fillOpacity: 1,
              }}
            >
              <Tooltip permanent direction="top" offset={[0, -10]} opacity={0.95}>
                {staticLabel || selected?.name || "物品位置"}
              </Tooltip>
            </CircleMarker>
          ) : null}
        </MapContainer>
      </div>
      <figcaption className="mt-2 flex items-center justify-between gap-3 text-[11px] text-muted-foreground">
        <span>{picker ? "点击地图或圆点选择位置" : staticLabel || selected?.name || "校园示意地图"}</span>
        <span className="tabular">
          {selected ? `${selected.lat.toFixed(5)}, ${selected.lng.toFixed(5)}` : "本地离线地图"}
        </span>
      </figcaption>
    </figure>
  );
}
