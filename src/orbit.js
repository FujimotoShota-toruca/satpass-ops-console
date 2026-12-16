import { json2satrec, twoline2satrec } from "satellite.js";

const records = new WeakMap();

export function orbitRecord(sat) {
  if (!records.has(sat)) {
    records.set(sat, sat.omm ? json2satrec(sat.omm) : twoline2satrec(sat.line1.trim(), sat.line2.trim()));
  }
  return records.get(sat);
}

export function normalizeOmm(raw) {
  const omm = { MEAN_MOTION_DOT: 0, MEAN_MOTION_DDOT: 0, ...raw };
  if (omm.EPOCH instanceof Date) omm.EPOCH = omm.EPOCH.toISOString();
  if (typeof omm.EPOCH !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z?$/.test(omm.EPOCH)
      || !Number.isFinite(Date.parse(omm.EPOCH.replace(/Z?$/, "Z")))) {
    throw new Error("OMM の EPOCH (UTC) が不正です。");
  }
  for (const field of ["MEAN_MOTION", "ECCENTRICITY", "INCLINATION", "RA_OF_ASC_NODE",
    "ARG_OF_PERICENTER", "MEAN_ANOMALY", "BSTAR", "MEAN_MOTION_DOT", "MEAN_MOTION_DDOT"]) {
    const value = omm[field];
    if (!["number", "string"].includes(typeof value) || !String(value).trim() || !Number.isFinite(Number(value))) {
      throw new Error(`OMM の ${field} が不正です。`);
    }
  }
  if (!/^\d{1,9}$/.test(omm.NORAD_CAT_ID) || omm.MEAN_MOTION <= 0 || omm.ECCENTRICITY < 0
      || omm.ECCENTRICITY >= 1 || omm.INCLINATION < 0 || omm.INCLINATION > 180
      || (omm.MEAN_ELEMENT_THEORY && omm.MEAN_ELEMENT_THEORY !== "SGP4")) {
    throw new Error("SGP4 用の GP JSON を指定してください。");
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
