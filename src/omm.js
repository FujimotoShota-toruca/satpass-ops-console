import Papa from "papaparse";
import { SaxesParser } from "saxes";
import { normalizeOmm, keyName } from "./orbit.js";

const gpColumns = [
  "OBJECT_NAME", "OBJECT_ID", "EPOCH", "MEAN_MOTION", "ECCENTRICITY", "INCLINATION",
  "RA_OF_ASC_NODE", "ARG_OF_PERICENTER", "MEAN_ANOMALY", "EPHEMERIS_TYPE",
  "CLASSIFICATION_TYPE", "NORAD_CAT_ID", "ELEMENT_SET_NO", "REV_AT_EPOCH",
  "BSTAR", "MEAN_MOTION_DOT", "MEAN_MOTION_DDOT",
];

function parseXml(text) {
  const parser = new SaxesParser({ xmlns: true });
  const records = [];
  let current;
  let value = "";
  parser.on("doctype", () => { throw new Error("OMM XML の DOCTYPE は使用できません。"); });
  parser.on("opentag", ({ local }) => {
    if (local.toLowerCase() === "omm") current = {};
    value = "";
  });
  parser.on("text", chunk => { value += chunk; });
  parser.on("cdata", chunk => { value += chunk; });
  parser.on("closetag", ({ local, attributes }) => {
    if (local.toLowerCase() === "omm") {
      records.push(current);
      current = null;
    } else if (current && value.trim()) {
      const unit = attributes.units?.value;
      current[keyName(local)] = unit ? value.trim() + " [" + unit + "]" : value.trim();
    }
    value = "";
  });
  parser.write(text).close();
  return records;
}

function parseKvn(text) {
  const records = [];
  let current = {};
  for (const line of text.split(/\r?\n/)) {
    const pair = line.match(/^\s*(\w+)\s*=\s*(.*?)\s*$/);
    if (!pair || pair[1].toUpperCase() === "COMMENT") continue;
    const key = keyName(pair[1]);
    if (key in current && ["CCSDS_OMM_VERS", "OBJECT_NAME", "EPOCH"].includes(key)) {
      records.push(current);
      current = {};
    }
    current[key] = pair[2];
  }
  records.push(current);
  return records;
}

function parseTable(text) {
  const { data, errors } = Papa.parse(text, {
    skipEmptyLines: "greedy", comments: "#", delimitersToGuess: [",", "\t", ";"],
  });
  if (errors.length || !data.length) throw new Error("OMM CSV の区切りまたは引用符が不正です。");
  const columns = data[0].some(cell => keyName(cell) === "EPOCH") ? data.shift().map(keyName) : gpColumns;
  return data.map(row => {
    if (row.length !== columns.length) throw new Error("OMM CSV の列数が一致しません。");
    return Object.fromEntries(columns.map((column, i) => [column, row[i].trim()]));
  });
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch (error) {
    const lines = text.split(/\r?\n/).filter(line => line.trim());
    if (!lines.every(line => line.trim().startsWith("{"))) throw error;
    return lines.map(line => JSON.parse(line));
  }
}

function unwrap(entry) {
  const segment = entry?.body?.segment;
  if (!segment) return entry;
  return { ...segment.metadata, ...segment.data?.meanElements, ...segment.data?.tleParameters };
}

// A history feed can contain several epochs for one catalog number.
function latestRecords(entries) {
  if (!entries.length) throw new Error("OMM のデータが空です。");
  const latest = new Map();
  for (const entry of entries) {
    const record = normalizeOmm(unwrap(entry));
    const id = String(record.NORAD_CAT_ID);
    const prev = latest.get(id);
    if (!prev || record.EPOCH.replace(/Z$/, "") >= prev.EPOCH.replace(/Z$/, "")) latest.set(id, record);
  }
  return [...latest.values()];
}

// Return null for other inputs so the existing YAML and TLE readers can handle them.
export function readOmm(text) {
  const input = text.trim().replace(/\r\n?/g, "\n");
  if (input.startsWith("<")) return latestRecords(parseXml(input));
  if (input.startsWith("{") || input.startsWith("[")) {
    const data = parseJson(input);
    const entries = data?.ndm?.omm ?? data?.omm ?? data;
    if (typeof entries === "string") return null;
    if (!Array.isArray(entries) && !entries?.body?.segment && !Object.keys(entries ?? {}).some(k => keyName(k) === "NORAD_CAT_ID")) return null;
    if (data?.omm && (data.name || data.id || data.satellites || data.ground_stations)) return null;
    return latestRecords(Array.isArray(entries) ? entries : [entries]);
  }
  const first = input.split(/\r?\n/).find(line => line.trim() && !/^\s*(#|COMMENT\b)/i.test(line)) ?? "";
  if (/^\s*\w+\s*=/.test(first)) return latestRecords(parseKvn(input));
  if (/[,;\t]/.test(first) && (/\bNORAD_CAT_ID\b/i.test(first) || /[,;\t]\s*"?\d{4}-\d{2}-\d{2}T/.test(first))) {
    return latestRecords(parseTable(input));
  }
  return null;
}
