import test from "node:test";
import assert from "node:assert/strict";
import { propagate } from "satellite.js";
import { epochInfo, normalizeOmm, orbitRecord, revolutionAtEpoch } from "../src/orbit.js";
import { passCsv } from "../src/passExport.js";

const elements = {
  NORAD_CAT_ID: 100123, EPOCH: "2026-01-01T12:00:00.000000", REV_AT_EPOCH: 123456,
  MEAN_MOTION: 15.5, ECCENTRICITY: 0.0006, INCLINATION: 51.64, RA_OF_ASC_NODE: 120,
  ARG_OF_PERICENTER: 20, MEAN_ANOMALY: 340, BSTAR: 0.00018, MEAN_MOTION_DOT: 0.0001,
};
const tle = {
  line1: "1 25544U 98067A   26001.50000000  .00010000  00000+0  18000-3 0  9990",
  line2: "2 25544  51.6400 120.0000 0006000  20.0000 340.0000 15.50000000243991",
};

test("GP JSON keeps long identifiers and propagates like equivalent TLE elements", () => {
  const sat = { omm: normalizeOmm(elements) };
  assert.equal(orbitRecord(sat).satnum, "100123");
  const now = new Date("2026-01-02T13:02:00Z");
  assert.deepEqual(epochInfo(sat, now), { epoch: "2026-01-01T12:00:00.000Z", rev: "123456", age: "+1d 1h 2m" });
  assert.equal(epochInfo(tle, now).rev, "24399");
  assert.equal(epochInfo(tle, new Date("2026-01-01T11:55:00Z")).age, "−0h 5m");
  const a = propagate(orbitRecord(sat), now).position;
  const b = propagate(orbitRecord(tle), now).position;
  for (const axis of ["x", "y", "z"]) assert.ok(Math.abs(a[axis] - b[axis]) < 0.001);
});

test("missing revolution differs from zero and invalid OMM is rejected", () => {
  assert.equal(revolutionAtEpoch({ omm: {} }), null);
  assert.equal(revolutionAtEpoch({ omm: { REV_AT_EPOCH: 0 } }), "0");
  assert.throws(() => normalizeOmm({ ...elements, EPOCH: "invalid" }), /EPOCH/);
  assert.throws(() => normalizeOmm({ ...elements, MEAN_MOTION: null }), /MEAN_MOTION/);
});

test("CSV escapes user labels and includes every row beyond 64 passes", () => {
  const rows = Array.from({ length: 227 }, (_, i) => [i + 1, "NO"]);
  const csv = passCsv({ satellite: '=a,"b"', station: "地上局", timezone: "Asia/Tokyo", rows });
  assert.ok(csv.startsWith("\uFEFF"));
  assert.equal(csv.trimEnd().split("\r\n").length, 228);
  assert.ok(csv.endsWith('"\'=a,""b""","地上局","Asia/Tokyo","227","NO"\r\n'));
});
