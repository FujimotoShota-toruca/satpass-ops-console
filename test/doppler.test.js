import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import yaml from "js-yaml";
import { exportDopplerSettings, mergeDopplerSettings, selectDoppler, withDopplerSettings } from "../src/doppler.js";

const { doppler } = yaml.load(readFileSync(new URL("../config/split/doppler.yaml", import.meta.url), "utf8"));

test("named Doppler pairs switch together and survive YAML round trips", () => {
  const first = withDopplerSettings({ timezone: "Asia/Tokyo" }, doppler);
  assert.equal(first.activeDopplerId, "s_band");
  const next = selectDoppler(first, "vhf_uhf");
  assert.equal(next.timezone, "Asia/Tokyo");
  assert.equal(next.uplinkBaseFrequencyHz, 145000000);
  assert.equal(next.downlinkBaseFrequencyHz, 430000000);
  assert.equal(first.uplinkBaseFrequencyHz, 2036250000);
  const out = yaml.load(yaml.dump(exportDopplerSettings(next)));
  assert.deepEqual(out.doppler, doppler);
  assert.equal(out.freq_id, "vhf_uhf");
  assert.deepEqual(withDopplerSettings({}, out.doppler, out.freq_id), withDopplerSettings({}, doppler, "vhf_uhf"));
});

test("split YAML preserves named pairs and legacy single maps", () => {
  assert.deepEqual(mergeDopplerSettings([doppler[0]], [doppler[1]]), doppler);
  const single = mergeDopplerSettings({ uplink_base_frequency_hz: 1 }, { downlink_base_frequency_hz: 2 });
  const ops = { uplinkBaseFrequencyHz: 1, downlinkBaseFrequencyHz: 2 };
  assert.deepEqual(exportDopplerSettings(withDopplerSettings(ops, single)), { doppler: single });
});

test("reject invalid profiles before switching frequencies", () => {
  const entry = doppler[0];
  for (const invalid of [[], [entry, entry], [{ ...entry, id: " " }], [{ ...entry, uplink_base_frequency_hz: 0 }], [{ ...entry, downlink_base_frequency_hz: undefined }]]) {
    assert.throws(() => withDopplerSettings({}, invalid));
  }
  assert.throws(() => withDopplerSettings({}, doppler, "unknown"), /unknown/);
});
