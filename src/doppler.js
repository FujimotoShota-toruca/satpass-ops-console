function identifier(value) {
  return typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
}

function frequency(value, id, key) {
  const hz = typeof value === "number" || typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(hz) || hz <= 0) {
    throw new Error(`Doppler 設定「${id}」の ${key} は正の数値（Hz）で指定してください。`);
  }
  return hz;
}

// Unnamed single mappings retain the original defaults and output format.
export function mergeDopplerSettings(previous, incoming) {
  if (previous == null) return incoming;
  const named = value => Array.isArray(value) || (value?.id ?? value?.freq_id) != null;
  if (!named(previous) && !named(incoming)) return { ...previous, ...incoming };
  return [previous, incoming].flat();
}

export function selectDoppler(ops, id) {
  const profile = ops.dopplerProfiles.find(item => item.id === id);
  if (!profile) throw new Error(`Doppler 設定「${id}」が見つかりません。`);
  return {
    ...ops,
    activeDopplerId: id,
    uplinkBaseFrequencyHz: profile.uplink_base_frequency_hz,
    downlinkBaseFrequencyHz: profile.downlink_base_frequency_hz,
  };
}

export function withDopplerSettings(ops, settings, activeId) {
  if (!Array.isArray(settings) && (settings?.id ?? settings?.freq_id) == null && activeId == null) return ops;
  const entries = Array.isArray(settings) ? settings : [settings];
  if (!entries.length) throw new Error("doppler に設定がありません。");
  const seen = new Set();
  const dopplerProfiles = entries.map((item, i) => {
    const id = identifier(item?.id ?? item?.freq_id);
    if (!id) throw new Error(`doppler の ${i + 1} 件目に id が必要です。`);
    if (seen.has(id)) throw new Error(`Doppler 設定の id「${id}」が重複しています。`);
    seen.add(id);
    const name = identifier(item.name);
    return {
      id,
      ...(name ? { name } : {}),
      uplink_base_frequency_hz: frequency(item.uplink_base_frequency_hz ?? item.uplinkBaseFrequencyHz, id, "uplink_base_frequency_hz"),
      downlink_base_frequency_hz: frequency(item.downlink_base_frequency_hz ?? item.downlinkBaseFrequencyHz, id, "downlink_base_frequency_hz"),
    };
  });
  return selectDoppler({ ...ops, dopplerProfiles }, activeId == null ? dopplerProfiles[0].id : identifier(activeId));
}

export function exportDopplerSettings(ops) {
  if (ops.dopplerProfiles) {
    return { freq_id: ops.activeDopplerId, doppler: ops.dopplerProfiles };
  }
  return {
    doppler: {
      uplink_base_frequency_hz: ops.uplinkBaseFrequencyHz,
      downlink_base_frequency_hz: ops.downlinkBaseFrequencyHz,
    },
  };
}
