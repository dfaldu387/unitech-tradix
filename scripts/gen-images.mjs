import { writeFileSync, mkdirSync } from 'node:fs';

mkdirSync('public/products', { recursive: true });

const frame = (body, tint = '#eef2f6') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800" role="img">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="${tint}"/>
    </linearGradient>
    <linearGradient id="steel" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#e6ecf2"/><stop offset=".35" stop-color="#b9c6d3"/>
      <stop offset=".5" stop-color="#8697a8"/><stop offset=".7" stop-color="#b9c6d3"/>
      <stop offset="1" stop-color="#6f8095"/>
    </linearGradient>
    <linearGradient id="copper" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f3c9a4"/><stop offset=".4" stop-color="#c97b43"/>
      <stop offset=".65" stop-color="#9c5526"/><stop offset="1" stop-color="#6e3a18"/>
    </linearGradient>
    <linearGradient id="brass" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f6e2a8"/><stop offset=".45" stop-color="#d4af47"/>
      <stop offset=".75" stop-color="#9c7c23"/><stop offset="1" stop-color="#6d560f"/>
    </linearGradient>
    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M40 0H0V40" fill="none" stroke="#0f172a" stroke-opacity=".05" stroke-width="1"/>
    </pattern>
    <filter id="sh" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="14" stdDeviation="18" flood-color="#1e293b" flood-opacity=".22"/>
    </filter>
  </defs>
  <rect width="800" height="800" fill="url(#bg)"/>
  <rect width="800" height="800" fill="url(#grid)"/>
  <ellipse cx="400" cy="648" rx="236" ry="30" fill="#0f172a" opacity=".10"/>
  ${body}
</svg>
`;

/* --- Stick electrodes: a fanned bundle, flux-coated with a bare strike end --- */
const electrode = (coat, coatDark, tipTint) => {
  const rods = [-22, -11, 0, 11, 22].map((a, i) => {
    const y = 300 + i * 46;
    return `<g transform="rotate(${a * 0.35} 400 ${y})" filter="url(#sh)">
      <rect x="146" y="${y - 15}" width="420" height="30" rx="15" fill="${coat}"/>
      <rect x="146" y="${y - 15}" width="420" height="11" rx="6" fill="#ffffff" opacity=".28"/>
      <rect x="146" y="${y + 4}" width="420" height="11" rx="6" fill="${coatDark}" opacity=".55"/>
      <rect x="560" y="${y - 10}" width="104" height="20" rx="10" fill="url(#steel)"/>
      <circle cx="660" cy="${y}" r="10" fill="${tipTint}"/>
    </g>`;
  }).join('');
  return rods;
};

writeFileSync('public/products/e6013.svg',
  frame(electrode('#c2410c', '#7c2d12', '#64748b'), '#fdf1e7'));

writeFileSync('public/products/e7018.svg',
  frame(electrode('#44403c', '#1c1917', '#94a3b8'), '#edeef1'));

/* --- MIG spool: layered windings on a flanged plastic spool --- */
const windings = Array.from({ length: 16 }, (_, i) =>
  `<circle cx="400" cy="396" r="${232 - i * 9}" fill="none" stroke="${i % 2 ? '#b45309' : '#d97706'}" stroke-width="7" opacity=".9"/>`
).join('');

writeFileSync('public/products/mig-wire.svg', frame(`
  <g filter="url(#sh)">
    <circle cx="400" cy="396" r="252" fill="#1e293b"/>
    <circle cx="400" cy="396" r="244" fill="#0f172a"/>
    ${windings}
    <circle cx="400" cy="396" r="96" fill="#1e293b"/>
    <circle cx="400" cy="396" r="88" fill="#334155"/>
    <circle cx="400" cy="396" r="40" fill="#0b1220"/>
    <circle cx="400" cy="396" r="252" fill="none" stroke="#ffffff" stroke-opacity=".10" stroke-width="3"/>
    <path d="M400 144a252 252 0 0 1 178 74" fill="none" stroke="#ffffff" stroke-opacity=".30" stroke-width="7" stroke-linecap="round"/>
    <path d="M632 396c0 60 42 86 96 74" fill="none" stroke="#d97706" stroke-width="7" stroke-linecap="round"/>
  </g>`, '#eceff4'));

/* --- TIG rods: straight bright-cleaned cut lengths, banded --- */
const tig = Array.from({ length: 7 }, (_, i) => {
  const y = 286 + i * 36;
  return `<g filter="url(#sh)">
    <rect x="98" y="${y}" width="604" height="16" rx="8" fill="url(#steel)"/>
    <rect x="98" y="${y + 2}" width="604" height="5" rx="3" fill="#ffffff" opacity=".55"/>
    <rect x="650" y="${y - 1}" width="30" height="18" rx="4" fill="#0ea5e9" opacity=".85"/>
  </g>`;
}).join('');

writeFileSync('public/products/tig-wire.svg', frame(`
  ${tig}
  <g filter="url(#sh)">
    <rect x="300" y="262" width="34" height="304" rx="10" fill="#0f172a" opacity=".88"/>
    <rect x="300" y="262" width="34" height="304" rx="10" fill="none" stroke="#f97316" stroke-width="4"/>
  </g>`, '#edf1f5'));

/* --- Contact tip: threaded copper tip, sectioned --- */
writeFileSync('public/products/contact-tip.svg', frame(`
  <g filter="url(#sh)" transform="translate(0 20)">
    <rect x="190" y="340" width="300" height="104" rx="18" fill="url(#copper)"/>
    ${Array.from({ length: 9 }, (_, i) =>
      `<rect x="${206 + i * 30}" y="340" width="12" height="104" fill="#5c2f12" opacity=".35"/>`).join('')}
    <path d="M490 340h66l74 40v24l-74 40h-66z" fill="url(#copper)"/>
    <rect x="150" y="364" width="44" height="56" rx="10" fill="#7c4420"/>
    <rect x="190" y="382" width="440" height="20" rx="10" fill="#0b1220" opacity=".55"/>
    <rect x="190" y="352" width="300" height="14" rx="7" fill="#ffffff" opacity=".30"/>
  </g>`, '#f7efe8'));

/* --- Gas nozzle: conical brass shroud with chrome bore --- */
writeFileSync('public/products/nozzle.svg', frame(`
  <g filter="url(#sh)">
    <path d="M250 268h300v150l-72 190H322l-72-190z" fill="url(#brass)"/>
    <path d="M250 268h300v34H250z" fill="#f0dca0" opacity=".8"/>
    <ellipse cx="400" cy="268" rx="150" ry="36" fill="#f3e3b4"/>
    <ellipse cx="400" cy="268" rx="104" ry="24" fill="#2b3442"/>
    <ellipse cx="400" cy="268" rx="96" ry="20" fill="#0b1220"/>
    <ellipse cx="400" cy="608" rx="78" ry="20" fill="#8a6c18"/>
    <ellipse cx="400" cy="608" rx="54" ry="13" fill="#0b1220"/>
    <path d="M276 300l-10 120 56 160" fill="none" stroke="#ffffff" stroke-opacity=".35" stroke-width="10" stroke-linecap="round"/>
  </g>`, '#faf4e2'));

/* --- Anti-spatter aerosol can --- */
writeFileSync('public/products/anti-spatter.svg', frame(`
  <g filter="url(#sh)">
    <rect x="290" y="246" width="220" height="372" rx="30" fill="url(#steel)"/>
    <rect x="290" y="310" width="220" height="196" fill="#0369a1"/>
    <rect x="290" y="310" width="220" height="30" fill="#075985"/>
    <rect x="316" y="356" width="168" height="16" rx="8" fill="#ffffff" opacity=".92"/>
    <rect x="316" y="390" width="124" height="12" rx="6" fill="#ffffff" opacity=".62"/>
    <rect x="316" y="418" width="146" height="12" rx="6" fill="#f97316"/>
    <rect x="316" y="446" width="96" height="12" rx="6" fill="#ffffff" opacity=".45"/>
    <rect x="330" y="246" width="30" height="372" fill="#ffffff" opacity=".22"/>
    <rect x="352" y="186" width="96" height="62" rx="12" fill="#cbd5e1"/>
    <rect x="344" y="160" width="112" height="34" rx="14" fill="#e2e8f0"/>
    <rect x="378" y="134" width="44" height="30" rx="10" fill="#f97316"/>
    <ellipse cx="400" cy="246" rx="110" ry="18" fill="#dbe3ea"/>
  </g>`, '#eaf1f6'));

console.log('generated 7 product images');
