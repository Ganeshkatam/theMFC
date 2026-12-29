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
});

test("mapplsService caches OAuth token and uses Mappls autosuggest + rev-geocode", async () => {
  const calls = [];
  const fakeFetch = async (url) => {
    calls.push(url);
    if (url.includes("outpost.mappls.com/api/security/oauth/token")) {
      return new Response(
        JSON.stringify({ access_token: "tok_abc", expires_in: 3600 }),
        { status: 200 }
      );
    }
    if (url.includes("atlas.mappls.com/api/places/autosuggest/json")) {
      return new Response(
        JSON.stringify({
          suggestedLocations: [
            {
              eLoc: "ELOC1",
              placeName: "Tagarapuvalasa",
              placeAddress: "Bheemunipatnam, Visakhapatnam, Andhra Pradesh, India",
              pincode: "531162",
              latitude: 17.9325,
              longitude: 83.4285,
            },
          ],
        }),
        { status: 200 }
      );
    }
    if (url.includes("search.mappls.com/search/address/rev-geocode")) {
      return new Response(
        JSON.stringify({
          results: [
            {
              formatted_address: "Adarsanagar, Tagarapuvalasa, Andhra Pradesh, India",
              pincode: "531162",
              locality: "Tagarapuvalasa",
              city: "Visakhapatnam",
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
    env: { MAPPLS_CLIENT_ID: "cid", MAPPLS_CLIENT_SECRET: "csec" },
    fetchImpl: fakeFetch,
  });

  const searchRes = await svc.searchPlaces({ query: "Tagarapuvalasa", lat: 17.93, lng: 83.42 });
  assert.equal(searchRes.provider, "mappls");
  assert.equal(searchRes.results.length, 1);
  assert.equal(searchRes.results[0].eLoc, "ELOC1");
  assert.equal(
    searchRes.results[0].displayName,
    "Tagarapuvalasa, Bheemunipatnam, Visakhapatnam, Andhra Pradesh, 531162"
  );

  const revRes = await svc.reverseGeocode({ lat: 17.9264, lng: 83.4253 });
  assert.equal(revRes.provider, "mappls");
  assert.equal(revRes.pin, "531162");
  assert.equal(revRes.locality, "Tagarapuvalasa");

  // OAuth token fetched only ONCE across both calls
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
