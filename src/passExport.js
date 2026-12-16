const headings = ["#", "Ops", "AOS", "MaxEL Time", "LOS", "MaxEL (deg)", "Range@MaxEL (km)"];

function csvCell(value) {
  // Neutralize spreadsheet formulas in configurable names.
  const text = String(value).replace(/^(?=\s*[=+@-])/, "'");
  return '"' + text.replaceAll('"', '""') + '"';
}

export function passCsv({ satellite, station, timezone, rows }) {
  const header = ["Satellite", "Ground station", "Timezone", ...headings];
  const data = rows.map(row => [satellite, station, timezone, ...row]);
  return "\uFEFF" + [header, ...data].map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export async function savePassPdf({ satellite, station, timezone, rows, period }, filename) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ orientation: "landscape", format: "a4", compress: true });
  // Use browser fonts for user-defined names, including Japanese ground stations.
  const names = document.createElement("canvas");
  names.width = 2400;
  names.height = 54;
  const context = names.getContext("2d");
  context.font = "36px sans-serif";
  context.fillStyle = "#14465b";
  context.fillText(satellite + "   /   " + station, 0, 40, names.width);

  const columns = [13, 25, 43, 94, 145, 198, 233];
  const perPage = 22;
  const pages = Math.ceil(rows.length / perPage);
  for (let i = 0; i < pages; i++) {
    if (i) pdf.addPage();
    pdf.setTextColor("#14334c").setFont("helvetica", "bold").setFontSize(15);
    pdf.text("Visible Passes", 11, 13);
    pdf.setFontSize(10).text(period + "  /  " + timezone, 60, 13);
    pdf.text((i + 1) + " / " + pages, 285, 13, { align: "right" });
    pdf.addImage(names, "PNG", 11, 17, 270, 6.075, "names");
    pdf.setFillColor("#14465b").rect(11, 27, 275, 8, "F");
    pdf.setTextColor("#ffffff").setFontSize(9);
    headings.forEach((label, col) => pdf.text(label, columns[col], 32));
    pdf.setFont("helvetica", "normal").setTextColor("#14334c");
    rows.slice(i * perPage, (i + 1) * perPage).forEach((row, index) => {
      const y = 35 + 7.3 * index;
      if (index % 2) pdf.setFillColor("#edf5f8").rect(11, y, 275, 7.3, "F");
      row.forEach((value, col) => pdf.text(String(value), columns[col], y + 5));
    });
  }
  pdf.save(filename);
}
