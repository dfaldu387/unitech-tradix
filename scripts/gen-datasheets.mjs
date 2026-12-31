/**
 * Generates the placeholder technical datasheets the demo SKUs link to, so the
 * "Download datasheet" button resolves to a real PDF instead of a 404.
 * Minimal, dependency-free PDF 1.4 writer. Run: npm run gen:datasheets
 */
import { mkdirSync, writeFileSync } from 'node:fs';

mkdirSync('public/datasheets', { recursive: true });

const SHEETS = [
  {
    file: 'unitech-shield-6013',
    title: 'Unitech Shield 6013',
    sub: 'Rutile Coated Mild Steel Electrode',
    rows: [
      ['Classification', 'AWS A5.1 E6013 / IS 814 ER 4211X'],
      ['Current', 'AC (min 45 V OCV) or DC, both polarities'],
      ['Tensile strength', '430 - 510 MPa'],
      ['Yield strength', '330 MPa min'],
      ['Elongation', '22% min'],
      ['Sizes', '2.50 / 3.15 / 4.00 mm'],
      ['Packaging', '5 kg carton, 4 x 5 kg per master'],
      ['Applications', 'Sheet metal, light structural, tack welding'],
    ],
  },
  {
    file: 'unitech-lohy-7018',
    title: 'Unitech LoHy 7018',
    sub: 'Basic Low-Hydrogen Iron-Powder Electrode',
    rows: [
      ['Classification', 'AWS A5.1 E7018-1 H4R'],
      ['Current', 'DC electrode positive, or AC'],
      ['Tensile strength', '490 - 560 MPa'],
      ['Yield strength', '400 MPa min'],
      ['Impact (Charpy V)', '47 J min at -30 C'],
      ['Diffusible hydrogen', 'H4 (max 4 ml / 100 g)'],
      ['Re-drying', '300 - 350 C for 1 hour'],
      ['Applications', 'Pressure parts, heavy structurals, restrained joints'],
    ],
  },
  {
    file: 'unitech-mig-er70s-6',
    title: 'Unitech MIG ER70S-6',
    sub: 'Copper-Coated Solid GMAW Wire',
    rows: [
      ['Classification', 'AWS A5.18 ER70S-6 / SFA 5.18'],
      ['Shielding gas', 'CO2 or 80/20 Ar-CO2, 12-16 l/min'],
      ['Tensile strength', '480 - 600 MPa'],
      ['Yield strength', '400 MPa min'],
      ['Elongation', '22% min'],
      ['Sizes', '0.80 / 1.00 / 1.20 mm'],
      ['Spool', '15 kg precision-layer wound'],
      ['Applications', 'Sheet metal, structural fabrication, robotic welding'],
    ],
  },
  {
    file: 'unitech-corflux-71t-1',
    title: 'Unitech CorFlux 71T-1',
    sub: 'Rutile Flux-Cored Gas-Shielded Wire',
    rows: [
      ['Classification', 'AWS A5.20 E71T-1C/M'],
      ['Shielding gas', 'CO2 or 75-80% Ar balance CO2'],
      ['Tensile strength', '490 - 620 MPa'],
      ['Impact (Charpy V)', '27 J min at -20 C'],
      ['Position', 'All positional, fast-freezing slag'],
      ['Sizes', '1.20 / 1.60 mm'],
      ['Spool', '15 kg, VCI wrapped'],
      ['Applications', 'Shipyard, bridge and heavy plate fabrication'],
    ],
  },
  {
    file: 'unitech-tig-er308l',
    title: 'Unitech TIG ER308L',
    sub: 'Austenitic Stainless GTAW Filler Rod',
    rows: [
      ['Classification', 'AWS A5.9 ER308L'],
      ['Composition', '19-21 Cr, 9-11 Ni, C max 0.03%'],
      ['Shielding gas', 'Argon 99.99%, 8-12 l/min'],
      ['Tensile strength', '520 MPa min'],
      ['Base metals', 'AISI 304, 304L, 321, 347'],
      ['Sizes', '1.60 / 2.00 / 2.40 mm'],
      ['Length', '1000 mm cut lengths, 5 kg carton'],
      ['Note', 'Low carbon resists chromium-carbide precipitation'],
    ],
  },
  {
    file: 'unitech-tig-er316l',
    title: 'Unitech TIG ER316L',
    sub: 'Molybdenum-Bearing Stainless GTAW Filler Rod',
    rows: [
      ['Classification', 'AWS A5.9 ER316L'],
      ['Composition', '18-20 Cr, 11-14 Ni, 2-3 Mo, C max 0.03%'],
      ['Shielding gas', 'Argon 99.99%, 8-12 l/min'],
      ['Tensile strength', '520 MPa min'],
      ['Base metals', 'AISI 316, 316L, 317'],
      ['Sizes', '1.60 / 2.00 / 2.40 mm'],
      ['Service', 'Chloride and acid service - dairy, pharma, marine'],
      ['Note', 'Priced against LME nickel; quoted on the day'],
    ],
  },
  {
    file: 'unitech-anti-spatter',
    title: 'Unitech Anti-Spatter Spray',
    sub: 'Silicone-Free Water-Based Release Emulsion',
    rows: [
      ['Pack size', '400 ml aerosol, carton of 12'],
      ['Base', 'Water-based emulsion, silicone free'],
      ['Paintability', 'Leaves no film that rejects paint or powder coat'],
      ['Application', 'Torch nozzles, fixtures, workpiece surface'],
      ['Flash point', 'Non-flammable propellant'],
      ['Storage', '5 - 40 C, away from direct sunlight'],
      ['HSN', '34031900'],
      ['Safety', 'Ventilate the bay; avoid eye contact'],
    ],
  },
];

/** Escapes the four characters that are special inside a PDF string literal. */
const esc = (s) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

function buildPdf({ title, sub, rows }) {
  const ops = [];
  const text = (font, size, x, y, value, gray = 0) =>
    ops.push(
      'BT',
      `${gray} g`,
      `/${font} ${size} Tf`,
      `1 0 0 1 ${x} ${y} Tm`,
      `(${esc(value)}) Tj`,
      'ET',
    );

  // Header band
  ops.push('0.102 0.125 0.161 rg', '0 742 612 50 re', 'f');
  text('F2', 17, 48, 762, 'UNITECH TRADEX', 1);
  text('F1', 8.5, 48, 749, 'Welding Electrodes  |  MIG Wire  |  TIG Wire  |  Industrial Consumables', 1);

  text('F2', 20, 48, 700, title);
  text('F1', 11, 48, 682, sub, 0.35);

  ops.push('0.976 0.451 0.086 RG', '2 w', '48 670 m', '160 670 l', 'S');
  text('F2', 10, 48, 644, 'TECHNICAL DATA');

  let y = 620;
  rows.forEach(([k, v], i) => {
    if (i % 2 === 0) ops.push('0.957 0.965 0.973 rg', `44 ${y - 7} 524 24 re`, 'f');
    text('F2', 9.5, 52, y, k);
    text('F1', 9.5, 230, y, v, 0.2);
    y -= 24;
  });

  y -= 18;
  ops.push('0.85 0.87 0.89 RG', '0.7 w', `48 ${y} m`, `564 ${y} l`, 'S');
  y -= 20;
  text('F1', 8, 48, y, 'Values are typical all-weld-metal results and are not a guarantee of properties.', 0.45);
  y -= 13;
  text('F1', 8, 48, y, 'Confirm the grade against your WPS before production welding. Test certificates on request.', 0.45);
  y -= 13;
  text('F1', 8, 48, y, 'Unitech Tradex  |  Industrial Estate, Rajkot, Gujarat, India  |  sales@unitechtradex.com', 0.45);

  const content = ops.join('\n');

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] ' +
      '/Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });

  const xref = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) pdf += `${String(o).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

  return Buffer.from(pdf, 'latin1');
}

for (const sheet of SHEETS) {
  writeFileSync(`public/datasheets/${sheet.file}.pdf`, buildPdf(sheet));
}
console.log(`generated ${SHEETS.length} datasheets`);
