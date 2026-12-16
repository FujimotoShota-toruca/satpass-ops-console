import { json2satrec, twoline2satrec } from "satellite.js";

const records = new WeakMap();

export function orbitRecord(sat) {
  if (!records.has(sat)) {
    records.set(sat, sat.omm ? json2satrec(sat.omm) : twoline2satrec(sat.line1.trim(), sat.line2.trim()));
  }
  return records.get(sat);
}

export function keyName(name) {
  return name.trim().replace(/([a-z])([A-Z])/g, "$1_$2").replace(/[- ]/g, "_").toUpperCase();
}

function utcEpoch(value) {
  if (value instanceof Date) return value.toISOString();
  const text = String(value).replace(" ", "T");
  const match = text.match(/^(\d{4})-(\d\d-\d\d|\d{3})T(\d\d:\d\d:\d\d(?:\.\d+)?)(Z|[+-]\d\d:\d\d)?$/);
  if (match) {
    const [, year, day, time, zone] = match;
    const date = day.length === 3
      ? new Date(Date.UTC(Number(year), 0, Number(day))).toISOString().slice(0, 10)
      : year + "-" + day;
    const utc = date + "T" + time;
    const parsed = new Date(utc + "Z");
    if (date.startsWith(year) && Number.isFinite(+parsed) && parsed.toISOString().startsWith(date)) {
      if (!zone || zone === "Z") return utc + (zone || "");
      const shifted = new Date(utc + zone);
      if (Number.isFinite(+shifted)) return shifted.toISOString().slice(0, 19) + time.slice(8) + "Z";
    }
  }
  throw new Error("OMM の EPOCH (UTC) が不正です。");
}

const units = {
  MEAN_MOTION: ["rev/day", "rev/d"],
  MEAN_MOTION_DOT: ["rev/day^2", "rev/d^2"],
  MEAN_MOTION_DDOT: ["rev/day^3", "rev/d^3"],
  INCLINATION: ["deg"], RA_OF_ASC_NODE: ["deg"], ARG_OF_PERICENTER: ["deg"], MEAN_ANOMALY: ["deg"],
  BSTAR: ["1/er", "er^-1", "1/earthradii"],
};

export function normalizeOmm(raw) {
  const fields = Object.entries(raw ?? {}).map(([name, value]) => [
    keyName(name), typeof value === "string" ? value.trim() : value,
  ]);
  const omm = { MEAN_MOTION_DOT: 0, MEAN_MOTION_DDOT: 0, ...Object.fromEntries(fields) };
  omm.EPOCH = utcEpoch(omm.EPOCH);
  for (const field of [...Object.keys(units), "ECCENTRICITY"]) {
    const value = omm[field];
    const parts = String(value).match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eEdD][+-]?\d+)?)\s*(?:\[([^\]]+)\])?$/);
    const number = Number(parts?.[1].replace(/[dD]/, "E"));
    const unit = parts?.[2]?.toLowerCase().replace(/\s/g, "").replace("**", "^");
    if (!["number", "string"].includes(typeof value) || !Number.isFinite(number)
        || (unit && !units[field]?.includes(unit))) {
      throw new Error("OMM の " + field + " が不正です。");
    }
    omm[field] = number;
  }
  const theory = String(omm.MEAN_ELEMENT_THEORY || "SGP4").toUpperCase().replace(/\s/g, "");
  if (!/^\d{1,9}$/.test(omm.NORAD_CAT_ID) || omm.MEAN_MOTION <= 0 || omm.ECCENTRICITY < 0
      || omm.ECCENTRICITY >= 1 || omm.INCLINATION < 0 || omm.INCLINATION > 180
      || !["SGP4", "SGP/SGP4"].includes(theory)
      || String(omm.TIME_SYSTEM || "UTC").toUpperCase() !== "UTC"
      || String(omm.CENTER_NAME || "EARTH").toUpperCase() !== "EARTH"
      || String(omm.REF_FRAME || "TEME").toUpperCase() !== "TEME") {
    throw new Error("地球周回の SGP4 用 OMM（TEME、UTC）を指定してください。");
  }
  return omm;
}

export function revolutionAtEpoch(sat) {
  const value = sat?.omm ? sat.omm.REV_AT_EPOCH : sat?.line2?.slice(63, 68).trim();
  return /^\d+$/.test(value) ? String(value) : null;
}

export function epochInfo(sat, now) {
  if (!sat) return null;
  const epoch = new Date(Math.round((orbitRecord(sat).jdsatepoch - 2440587.5) * 86400000));
  if (!Number.isFinite(epoch.getTime())) return null;
  const minutes = Math.floor(Math.abs(now - epoch) / 60000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes / 60) % 24;
  return {
    epoch: epoch.toISOString(),
    age: `${now < epoch ? "−" : "+"}${days ? days + "d " : ""}${hours}h ${minutes % 60}m`,
    rev: revolutionAtEpoch(sat) ?? "—",
  };
}
