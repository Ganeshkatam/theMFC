import assert from "node:assert/strict";
import test from "node:test";
import { cleanFormattedAddress, createMapplsService } from "../lib/mapplsService.mjs";

test("cleanFormattedAddress removes India and deduplicates repeated segments & PIN", () => {
  assert.equal(
    cleanFormattedAddress(
      ["Adarsanagar, Tagarapuvalasa, Visakhapatnam, Andhra Pradesh, 531162, India"],
      "531162"
    ),
    "Adarsanagar, Tagarapuvalasa, Visakhapatnam, Andhra Pradesh, 531162"
  );
  assert.equal(
    cleanFormattedAddress(["MFC Branch", "Tagarapuvalasa, 531162"], "531162"),
    "MFC Branch, Tagarapuvalasa, 531162"
  );
  assert.equal(
    cleanFormattedAddress(
      ["Bheemili Tagarapuvalasa Road, Wilsonpeta, Thagarapuvalasa, Andhra Pradesh. Pin-531162 (India)"],
      "531162"
    ),
    "Bheemili Tagarapuvalasa Road, Wilsonpeta, Thagarapuvalasa, Andhra Pradesh, 531162"
  );
});

test("mapplsService caches OAuth token and uses verified Mappls search + rev_geocode endpoints", async () => {
  const calls = [];
  const fakeFetch = async (url) => {
    calls.push(url);
    if (url.includes("outpost.mappls.com/api/security/oauth/token")) {
      return new Response(
        JSON.stringify({ access_token: "tok_abc", expires_in: 3600 }),
        { status: 200 }
      );
    }
    if (url.includes("atlas.mappls.com/api/places/search/json")) {
      return new Response(
        JSON.stringify({
          suggestedLocations: [
            {
              eLoc: "ELOC1",
              placeName: "Tagarapuvalasa",
              placeAddress: "Bheemunipatnam, Visakhapatnam, Andhra Pradesh, 531162",
            },
          ],
        }),
        { status: 200 }
      );
    }
    if (url.includes("apis.mappls.com/advancedmaps/v1/rest_key_test/rev_geocode")) {
      return new Response(
        JSON.stringify({
          results: [
            {
              formatted_address: "Wilsonpeta, Thagarapuvalasa, Andhra Pradesh. Pin-531162 (India)",
              pincode: "531162",
              locality: "Wilsonpeta",
              city: "Thagarapuvalasa",
              state: "Andhra Pradesh",
            },
          ],
        }),
        { status: 200 }
      );
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const svc = createMapplsService({
    env: {
      MAPPLS_CLIENT_ID: "cid",
      MAPPLS_CLIENT_SECRET: "csec",
      MAPPLS_REST_API_KEY: "rest_key_test",
    },
    fetchImpl: fakeFetch,
  });

  const searchRes = await svc.searchPlaces({ query: "Tagarapuvalasa", lat: 17.93, lng: 83.42 });
  assert.equal(searchRes.provider, "mappls");
  assert.equal(searchRes.results.length, 1);
  assert.equal(searchRes.results[0].eLoc, "ELOC1");
  assert.equal(searchRes.results[0].lat, null);
  assert.equal(searchRes.results[0].lng, null);
  assert.equal(
    searchRes.results[0].displayName,
    "Tagarapuvalasa, Bheemunipatnam, Visakhapatnam, Andhra Pradesh, 531162"
  );

  // Second search reuses cached OAuth token
  const searchRes2 = await svc.searchPlaces({ query: "Sangivalasa", lat: 17.91, lng: 83.41 });
  assert.equal(searchRes2.provider, "mappls");

  const revRes = await svc.reverseGeocode({ lat: 17.9325, lng: 83.4285 });
  assert.equal(revRes.provider, "mappls");
  assert.equal(revRes.pin, "531162");
  assert.equal(revRes.locality, "Wilsonpeta");
  assert.equal(
    revRes.displayName,
    "Wilsonpeta, Thagarapuvalasa, Andhra Pradesh, 531162"
  );

  // OAuth token fetched only ONCE across multiple calls
  const tokenCalls = calls.filter((u) => u.includes("outpost.mappls.com"));
  assert.equal(tokenCalls.length, 1);
});

test("mapplsService falls back transparently to OSM when Mappls keys are absent", async () => {
  const fakeFetch = async (url) => {
    if (url.includes("nominatim.openstreetmap.org/reverse")) {
      return new Response(
        JSON.stringify({
          display_name: "Adarsanagar, Tagarapuvalasa, India",
          address: { postcode: "531162", suburb: "Adarsanagar", state: "Andhra Pradesh" },
        }),
        { status: 200 }
      );
    }
    if (url.includes("nominatim.openstreetmap.org/search")) {
      return new Response(
        JSON.stringify([
          {
            place_id: 99,
            display_name: "Sangivalasa, Visakhapatnam, India",
            lat: "17.9167",
            lon: "83.4136",
          },
        ]),
        { status: 200 }
      );
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const svc = createMapplsService({ env: {}, fetchImpl: fakeFetch });
  const rev = await svc.reverseGeocode({ lat: 17.9264, lng: 83.4253 });
  assert.equal(rev.provider, "osm");
  assert.equal(rev.displayName, "Adarsanagar, Tagarapuvalasa, 531162");

  const srch = await svc.searchPlaces({ query: "Sangivalasa" });
  assert.equal(srch.provider, "osm");
  assert.equal(srch.results[0].lat, 17.9167);
});
