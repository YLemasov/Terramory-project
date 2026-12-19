import type { Metadata } from "next";
import { MAP_MODES, type MapMode } from "@/lib/constants";
import { getCurrentUser } from "@/lib/server/auth";
import { getGeocodingProvider } from "@/lib/server/geocoding";
import { publicUser } from "@/lib/server/users";
import { MapApp } from "@/components/map/MapApp";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

function geocoderProp() {
  const p = getGeocodingProvider();
  return p && { name: p.name, url: p.url };
}

function num(v: string | string[] | undefined, min: number, max: number) {
  const n = typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
}

export default async function Home({ searchParams }: PageProps<"/">) {
  const sp = await searchParams;
  const session = await getCurrentUser();
  const mode = (MAP_MODES as readonly string[]).includes(String(sp.mode)) ? (sp.mode as MapMode) : "explore";
  const memory = typeof sp.memory === "string" && /^[a-z0-9]{10,40}$/i.test(sp.memory) ? sp.memory : undefined;
  const lat = num(sp.lat, -85, 85);
  const lng = num(sp.lng, -180, 180);
  const zoom = num(sp.z, 1, 20);

  return (
    <MapApp
      user={session ? publicUser(session) : null}
      geocoder={geocoderProp()}
      initialMode={mode}
      initialMemoryId={memory}
      initialView={lat !== undefined && lng !== undefined ? { lat, lng, zoom: zoom ?? 12 } : { lat: 30, lng: 12, zoom: 1.6 }}
    />
  );
}
