import test from "node:test";
import assert from "node:assert/strict";
import { readOmm } from "../src/omm.js";

const sat = {
  OBJECT_NAME: "Test, A", OBJECT_ID: "2026-001A", EPOCH: "2026-01-01T00:00:00.123456",
  MEAN_MOTION: 15.5, ECCENTRICITY: 0.0006, INCLINATION: 51.64, RA_OF_ASC_NODE: 120,
  ARG_OF_PERICENTER: 20, MEAN_ANOMALY: 340, EPHEMERIS_TYPE: 0, CLASSIFICATION_TYPE: "U",
  NORAD_CAT_ID: 100123, ELEMENT_SET_NO: 999, REV_AT_EPOCH: 0, BSTAR: 0.00018,
  MEAN_MOTION_DOT: 0.0001, MEAN_MOTION_DDOT: 0,
};
const kvn = Object.entries(sat).map(([k,v]) => k + " = " + v).join("\r\n");
const xml = "<x:omm><body><segment>" + Object.entries(sat).map(([k,v]) =>
  "<" + k + ">" + v + "</" + k + ">").join("") + "</segment></body></x:omm>";

test("CSV, TSV and GP data without column headers preserve quoted names and zero", () => {
  for (const sep of [",", "\t", ";"]) {
    const row = Object.values(sat).map(v => JSON.stringify(v)).join(sep);
    for (const header of ["", Object.keys(sat).join(sep) + "\r\n"]) {
      const [entry, other] = readOmm("\uFEFF" + header + row + "\n" + row.replace("100123", "100124"));
      assert.equal(other.NORAD_CAT_ID, "100124");
      assert.equal(entry.OBJECT_NAME, sat.OBJECT_NAME);
      assert.equal(entry.MEAN_MOTION, 15.5);
      assert.equal(entry.REV_AT_EPOCH, "0");
    }
  }
});

test("KVN handles units, ordinal UTC date, SGP/SGP4 and multiple records", () => {
  const input = "CCSDS_OMM_VERS = 2.0\nMEAN_ELEMENT_THEORY = SGP/SGP4\n" +
    kvn.replace("15.5", "15.5 [rev/day]").replace("0.00018", ".18D-3 [1/ER]").replace("01-01T", "001T");
  const entries = readOmm(input + "\n\n" + input.replace("100123", "100124"));
  assert.equal(entries.length, 2);
  assert.equal(entries[0].EPOCH, sat.EPOCH);
  assert.equal(entries[0].BSTAR, sat.BSTAR);
});

test("XML supports namespaces and rejects unsupported units and DTDs", () => {
  const input = '<ndm xmlns:x="urn:test">' + xml + xml.replace("100123", "100124") + "</ndm>";
  assert.equal(readOmm(input).length, 2);
  assert.throws(() => readOmm(input.replace("<INCLINATION>", '<INCLINATION units="rad">')), /INCLINATION/);
  assert.throws(() => readOmm("<!DOCTYPE ndm>" + input), /DOCTYPE/);
});

test("JSON and JSON Lines keep the latest epoch for each NORAD ID", () => {
  const old = { ...sat, EPOCH: "2025-12-31T23:59:59Z" };
  for (const text of [JSON.stringify(sat), JSON.stringify([sat, old]), JSON.stringify(sat) + "\n" + JSON.stringify(old)]) {
    assert.deepEqual(readOmm(text), [sat]);
  }
});

test("distinguish settings from OMM and reject invalid records", () => {
  assert.equal(readOmm("satellites:\n  - omm: |\n      EPOCH = 2026-01-01T00:00:00"), null);
  assert.equal(readOmm('{"satellites":[]}'), null);
  assert.throws(() => readOmm(kvn.replace("2026-01-01", "2026-02-30")), /EPOCH/);
  assert.throws(() => readOmm("TIME_SYSTEM = TAI\n" + kvn), /UTC/);
  assert.throws(() => readOmm("[]"), /空/);
});
