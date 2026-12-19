import { getGeocodingProvider } from "@/lib/server/geocoding";
import { json, route } from "@/lib/server/http";

/** Lets the UI know whether address search is available and which service answers it. */
export const GET = route(async () => {
  const provider = getGeocodingProvider();
  return json({ configured: provider !== null, provider: provider && { name: provider.name, url: provider.url } });
});
