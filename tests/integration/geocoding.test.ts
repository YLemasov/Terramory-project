import { afterEach, describe, expect, it } from "vitest";
import {
  __setGeocodingFetch,
  autocomplete,
  getGeocodingProvider,
  isGeocodingConfigured,
  normalizePhotonFeature,
  reverseGeocode,
  tryReverseGeocode,
} from "@/lib/server/geocoding";

const ok = (body: unknown) => async () => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

function useProvider(provider: string, key = "") {
  process.env.GEOCODING_PROVIDER = provider;
  process.env.GEOAPIFY_API_KEY = key;
}

afterEach(() => {
  useProvider("none");
  __setGeocodingFetch(undefined);
});

describe("geocoding proxy", () => {
  it("chooses Geoapify with a key, Photon without one, and can be switched off", () => {
    useProvider("auto", "k");
    expect(getGeocodingProvider()?.id).toBe("geoapify");
    useProvider("auto", "");
    expect(getGeocodingProvider()?.id).toBe("photon");
    useProvider("geoapify", "");
    expect(getGeocodingProvider()).toBeNull();
    useProvider("none", "k");
    expect(getGeocodingProvider()).toBeNull();
  });

  it("reports 'not configured' when switched off instead of crashing", async () => {
    useProvider("none");
    expect(isGeocodingConfigured()).toBe(false);
    await expect(autocomplete("riga")).rejects.toMatchObject({ status: 503, code: "GEOCODING_NOT_CONFIGURED" });
    expect(await tryReverseGeocode(1, 2)).toBeNull();
  });

  it("normalises Geoapify results and keeps the key on the server", async () => {
    useProvider("auto", "secret-key");
    let calledUrl = "";
    __setGeocodingFetch(async (url) => {
      calledUrl = String(url);
      return ok({ results: [{ formatted: "Riga, Latvia", address_line1: "Riga", address_line2: "Latvia", lat: 56.95, lon: 24.1, city: "Riga", country: "Latvia", country_code: "lv", result_type: "city" }] })();
    });
    const [r] = await autocomplete("riga", { lat: 50, lon: 10 });
    expect(r).toMatchObject({ label: "Riga, Latvia", city: "Riga", countryCode: "LV", type: "city" });
    expect(calledUrl).toContain("api.geoapify.com");
    expect(calledUrl).toContain("format=json");
    expect(calledUrl).toContain("bias=proximity%3A10%2C50");
    expect(calledUrl).toContain("apiKey=secret-key");
    // The key never ends up in the returned data.
    expect(JSON.stringify(r)).not.toContain("secret-key");
  });

  it("uses keyless Photon as the fallback and normalises its GeoJSON", async () => {
    useProvider("auto", "");
    let calledUrl = "";
    let userAgent: string | null = null;
    __setGeocodingFetch(async (url, init) => {
      calledUrl = String(url);
      userAgent = new Headers(init?.headers).get("user-agent");
      return ok({
        type: "FeatureCollection",
        features: [
          {
            geometry: { type: "Point", coordinates: [24.1052, 56.9496] },
            properties: { name: "Dome Square", district: "Old Riga", city: "Riga", country: "Latvia", countrycode: "lv", type: "locality" },
          },
        ],
      })();
    });
    const [r] = await autocomplete("dome square", { lat: 56.9, lon: 24.1 });
    expect(calledUrl).toMatch(/^https:\/\/photon\.komoot\.io\/api\?/);
    expect(calledUrl).toContain("q=dome+square");
    expect(calledUrl).toContain("lat=56.9000");
    expect(userAgent).toMatch(/^Terramory\//);
    expect(r).toMatchObject({ line1: "Dome Square", line2: "Riga, Latvia", lat: 56.9496, lon: 24.1052, city: "Riga", countryCode: "LV", type: "suburb" });

    __setGeocodingFetch(async (url) => {
      calledUrl = String(url);
      return ok({ features: [] })();
    });
    expect(await reverseGeocode(10, 20)).toBeNull();
    expect(calledUrl).toContain("photon.komoot.io/reverse?");
  });

  it("asks providers for place names in the user's language and caches per language", async () => {
    useProvider("auto", "k");
    const urls: string[] = [];
    __setGeocodingFetch(async (url) => {
      urls.push(String(url));
      return ok({ results: [] })();
    });
    await autocomplete("riga");
    await autocomplete("riga", { lang: "lv" });
    await autocomplete("riga", { lang: "lv" });
    await autocomplete("riga", { lang: "ru" });
    expect(urls).toHaveLength(3);
    expect(urls[0]).toContain("lang=en");
    expect(urls[1]).toContain("lang=lv");
    expect(urls[2]).toContain("lang=ru");

    // Photon only knows a few languages: English is asked for explicitly, others get local names.
    useProvider("photon");
    urls.length = 0;
    await reverseGeocode(56.9, 24.1, "en");
    await reverseGeocode(56.9, 24.1, "ru");
    expect(urls[0]).toContain("lang=en");
    expect(urls[1]).not.toContain("lang=");
  });

  it("builds sensible Photon labels for houses, cities and countries", () => {
    const house = normalizePhotonFeature({
      geometry: { coordinates: [24.11, 56.95] },
      properties: { street: "Vaļņu iela", housenumber: "43", city: "Riga", country: "Latvia", countrycode: "LV", type: "house" },
    });
    expect(house).toMatchObject({ line1: "Vaļņu iela 43", line2: "Riga, Latvia", type: "building" });
    const city = normalizePhotonFeature({ geometry: { coordinates: [24.1, 56.9] }, properties: { name: "Riga", country: "Latvia", type: "city" } });
    expect(city).toMatchObject({ line1: "Riga", line2: "Latvia", city: "Riga", type: "city" });
    expect(normalizePhotonFeature({ geometry: {}, properties: { name: "x" } })).toBeNull();
  });

  it("maps rate limiting, auth failures and outages to clear errors", async () => {
    useProvider("auto", "k");
    __setGeocodingFetch(async () => new Response("", { status: 429 }));
    await expect(reverseGeocode(1, 1)).rejects.toMatchObject({ code: "GEOCODING_RATE_LIMITED" });
    __setGeocodingFetch(async () => new Response("", { status: 401 }));
    await expect(reverseGeocode(1, 2)).rejects.toMatchObject({ code: "GEOCODING_AUTH_FAILED" });
    __setGeocodingFetch(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(reverseGeocode(1, 3)).rejects.toMatchObject({ code: "GEOCODING_UNAVAILABLE" });
    __setGeocodingFetch(async () => new Response("oops", { status: 500 }));
    await expect(reverseGeocode(1, 4)).rejects.toMatchObject({ code: "GEOCODING_UNAVAILABLE" });
    // The same mapping applies to the keyless provider.
    useProvider("photon");
    __setGeocodingFetch(async () => new Response("", { status: 429 }));
    await expect(reverseGeocode(1, 5)).rejects.toMatchObject({ code: "GEOCODING_RATE_LIMITED" });
  });

  it("ignores nameless or far-away answers (Geoapify's reply for open ocean)", async () => {
    useProvider("auto", "k");
    __setGeocodingFetch(ok({ results: [{ formatted: "", address_line1: 0, address_line2: "", lat: -34.31, lon: -18.31, result_type: "unknown" }] }));
    expect(await reverseGeocode(0, -30)).toBeNull();
    __setGeocodingFetch(ok({ results: [{ formatted: "Somewhere far", address_line1: "Somewhere far", lat: 10, lon: 10 }] }));
    expect(await reverseGeocode(0, -31)).toBeNull();
    __setGeocodingFetch(ok({ results: [{ formatted: "Pils iela 23, Riga", address_line1: "Pils iela 23", address_line2: "Riga", lat: 56.9497, lon: 24.1045 }] }));
    expect(await reverseGeocode(56.9496, 24.1052)).toMatchObject({ line1: "Pils iela 23" });
  });

  it("returns null when nothing is found and caches repeated lookups", async () => {
    useProvider("auto", "k");
    let calls = 0;
    __setGeocodingFetch(async () => {
      calls += 1;
      return ok({ results: [] })();
    });
    expect(await reverseGeocode(0, 0)).toBeNull();
    expect(await reverseGeocode(0, 0)).toBeNull();
    expect(calls).toBe(1);
  });
});
