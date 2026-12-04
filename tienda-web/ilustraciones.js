// Ilustraciones vectoriales originales de cada producto en tres vistas: frente, detalle y ambiente.
// Se dibujan en el navegador (SVG), así que no dependen de imágenes externas ni de marcas registradas.
(function () {
  const COLORES = {
    'plata': '#c3c8d0', 'grafito': '#4b5059', 'blanco': '#f3f3f0', 'azul cielo': '#9cc7ea',
    'azul índigo': '#34497a', 'negro/blanco': '#25272c', 'negro': '#25272c', 'gris': '#8a8f98', 'rojo': '#c8403a',
    'acero': '#b9bec6', 'caqui': '#c3a676', 'azul claro': '#8fb3d9', 'rosa': '#e8a0b4', 'café': '#7a5233',
  };
  const BASE = { REF: '#c3c8d0', LAV: '#eef0f2', TV: '#1d2026', LAP: '#5d6470', CAM: '#9cc7ea', PAN: '#34497a', TEN: '#25272c', SAR: '#2b2d31', OLL: '#9aa0a8', LIC: '#25272c', BOT: '#7a5233', BLU: '#f3f3f0' };

  function clase(p) {
    const pref = (p.sku || '').split('-')[0];
    if (pref === 'BOT') return 'TEN';
    if (pref === 'BLU') return 'CAM';
    if (BASE[pref] && pref !== 'BOT' && pref !== 'BLU') return pref;
    if (p.tipo === 'linea_blanca') return 'REF';
    if (p.tipo === 'electronica') return 'TV';
    if (p.tipo === 'ropa') return 'CAM';
    if (p.tipo === 'calzado') return 'TEN';
    return 'BOLSA';
  }
  function colorDe(p, c) {
    const nombre = ((p.atributos || {}).color || '').toLowerCase();
    return COLORES[nombre] || BASE[c] || '#9aa3b2';
  }
  const fondo = (a, b, id) => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="400" height="400" fill="url(#${id})"/>`;
  const sombra = (cx, cy, rx) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${rx * 0.12}" fill="#000" opacity=".12"/>`;
  const piso = (y, c) => `<rect x="0" y="${y}" width="400" height="${400 - y}" fill="${c}"/>`;
  const planta = (x, y) => `<rect x="${x - 14}" y="${y - 30}" width="28" height="30" rx="4" fill="#c97b4a"/><path d="M${x} ${y - 30} q-28 -40 -6 -70 q4 30 6 70 q2 -45 26 -60 q-6 35 -26 60" fill="#3f8f5a"/>`;

  // --------------------------------------------------------------- dibujos por tipo
  const D = {
    REF: {
      frente: (c) => `${sombra(200, 352, 80)}<rect x="130" y="50" width="140" height="300" rx="14" fill="${c}" stroke="#00000022" stroke-width="2"/>
        <line x1="130" y1="140" x2="270" y2="140" stroke="#00000030" stroke-width="3"/>
        <rect x="248" y="70" width="8" height="48" rx="4" fill="#00000035"/><rect x="248" y="160" width="8" height="90" rx="4" fill="#00000035"/>
        <rect x="150" y="180" width="44" height="64" rx="6" fill="#00000018"/><rect x="160" y="192" width="24" height="30" rx="3" fill="#2a2d33"/>
        <rect x="142" y="350" width="16" height="8" fill="#555"/><rect x="242" y="350" width="16" height="8" fill="#555"/>
        <path d="M140 60 L170 60 L140 120 Z" fill="#fff" opacity=".25"/>`,
      detalle: (c) => `<rect x="40" y="40" width="320" height="320" rx="20" fill="${c}"/>
        <rect x="90" y="80" width="150" height="220" rx="16" fill="#00000020"/><rect x="120" y="110" width="90" height="120" rx="10" fill="#2a2d33"/>
        <rect x="150" y="230" width="30" height="16" rx="4" fill="#9aa"/><circle cx="135" cy="275" r="9" fill="#5ab0e6"/><circle cx="165" cy="275" r="9" fill="#ffffffcc"/><circle cx="195" cy="275" r="9" fill="#ffffffcc"/>
        <rect x="268" y="90" width="64" height="64" rx="10" fill="#2f9e5b"/><text x="300" y="134" font-size="30" font-weight="700" fill="#fff" text-anchor="middle" font-family="Arial">A+</text>
        <text x="300" y="186" font-size="15" fill="#333" text-anchor="middle" font-family="Arial">Inverter</text>`,
      ambiente: (c) => `${piso(300, '#d9c7ae')}<rect x="0" y="0" width="400" height="300" fill="#eef1f4"/>
        <g opacity=".5">${[0, 1, 2, 3, 4, 5].map(i => `<line x1="0" y1="${150 + i * 25}" x2="230" y2="${150 + i * 25}" stroke="#cdd5de"/>`).join('')}</g>
        <rect x="10" y="180" width="220" height="120" fill="#7a5b44"/><rect x="0" y="170" width="235" height="14" fill="#e9e4dc"/>
        <rect x="30" y="200" width="80" height="90" rx="4" fill="#8f6c52"/><rect x="125" y="200" width="80" height="90" rx="4" fill="#8f6c52"/>
        <rect x="20" y="40" width="200" height="70" rx="4" fill="#8f6c52"/>${sombra(305, 318, 55)}
        <rect x="255" y="70" width="100" height="245" rx="10" fill="${c}" stroke="#00000022"/><line x1="255" y1="140" x2="355" y2="140" stroke="#00000030" stroke-width="3"/>
        <rect x="340" y="85" width="6" height="40" rx="3" fill="#00000035"/><rect x="340" y="155" width="6" height="70" rx="3" fill="#00000035"/>${planta(380, 300)}`,
    },
    LAV: {
      frente: (c) => `${sombra(200, 345, 90)}<rect x="110" y="110" width="180" height="230" rx="12" fill="${c}" stroke="#00000022" stroke-width="2"/>
        <rect x="110" y="110" width="180" height="50" rx="12" fill="#dfe3e8"/><circle cx="250" cy="135" r="15" fill="#9aa3b0"/><circle cx="250" cy="135" r="5" fill="#5d6470"/>
        <rect x="130" y="128" width="60" height="14" rx="3" fill="#1f2a36"/><text x="160" y="139" font-size="10" fill="#5ef1c4" text-anchor="middle" font-family="monospace">0:58</text>
        <rect x="115" y="96" width="170" height="18" rx="6" fill="#cfd5dc"/><rect x="180" y="200" width="40" height="8" rx="4" fill="#00000022"/>`,
      detalle: () => `<rect x="30" y="30" width="340" height="340" rx="20" fill="#dfe3e8"/><circle cx="200" cy="200" r="120" fill="#c3c9d1"/><circle cx="200" cy="200" r="88" fill="#9aa3b0"/>
        ${Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; return `<circle cx="${200 + 140 * Math.cos(a)}" cy="${200 + 140 * Math.sin(a)}" r="6" fill="${i === 2 ? '#2a6fdb' : '#7b8492'}"/>`; }).join('')}
        <rect x="194" y="120" width="12" height="44" rx="6" fill="#4b5059"/><circle cx="200" cy="200" r="22" fill="#7b8492"/>`,
      ambiente: (c) => `${piso(290, '#cfd6dd')}<rect width="400" height="290" fill="#e6f0f5"/><rect x="30" y="40" width="140" height="90" rx="6" fill="#fff"/><line x1="100" y1="40" x2="100" y2="130" stroke="#cfd8e0" stroke-width="4"/>
        ${sombra(260, 300, 70)}<rect x="190" y="140" width="140" height="160" rx="10" fill="${c}" stroke="#00000022"/><rect x="190" y="140" width="140" height="34" rx="10" fill="#dfe3e8"/><circle cx="300" cy="157" r="10" fill="#9aa3b0"/>
        <path d="M40 300 L60 220 L130 220 L150 300 Z" fill="#d9a25f"/><path d="M60 220 q20 -25 40 -4 q20 -20 30 4" fill="#f5f5f5"/><circle cx="75" cy="215" r="10" fill="#9cc7ea"/>`,
    },
    TV: {
      frente: () => `${sombra(200, 330, 110)}<rect x="40" y="80" width="320" height="190" rx="10" fill="#1d2026"/>
        <defs><linearGradient id="cielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9a62"/><stop offset="1" stop-color="#ffd27a"/></linearGradient></defs>
        <rect x="50" y="90" width="300" height="170" rx="4" fill="url(#cielo)"/><circle cx="270" cy="150" r="24" fill="#fff3c4"/>
        <path d="M50 230 Q120 170 190 220 T350 200 L350 260 L50 260 Z" fill="#3f8f5a"/><path d="M50 245 Q150 210 240 240 T350 235 L350 260 L50 260 Z" fill="#2f7448"/>
        <rect x="180" y="270" width="40" height="40" fill="#2a2d33"/><rect x="130" y="306" width="140" height="10" rx="4" fill="#2a2d33"/>`,
      detalle: () => `<rect width="400" height="400" fill="#2a2d33"/><rect x="40" y="40" width="360" height="200" rx="10" fill="#111317"/><rect x="52" y="52" width="348" height="176" fill="#3a6bd1"/>
        <rect x="60" y="270" width="300" height="60" rx="8" fill="#1b1d22"/>${[0, 1, 2].map(i => `<rect x="${85 + i * 70}" y="288" width="44" height="22" rx="3" fill="#000"/><rect x="${91 + i * 70}" y="294" width="32" height="10" fill="#555"/>`).join('')}
        <text x="85" y="350" font-size="13" fill="#aab" font-family="Arial">HDMI 1   HDMI 2   HDMI 3</text>`,
      ambiente: () => `${piso(300, '#b98a64')}<rect width="400" height="300" fill="#f1ece4"/><rect x="70" y="60" width="260" height="150" rx="6" fill="#1d2026"/><rect x="78" y="68" width="244" height="134" fill="#3a6bd1"/>
        <rect x="60" y="220" width="280" height="50" rx="6" fill="#7a5b44"/>${planta(30, 300)}
        <rect x="90" y="300" width="230" height="70" rx="20" fill="#5b7fa6"/><rect x="80" y="290" width="40" height="80" rx="16" fill="#4b6c91"/><rect x="290" y="290" width="40" height="80" rx="16" fill="#4b6c91"/>`,
    },
    LAP: {
      frente: (c) => `${sombra(200, 318, 130)}<rect x="90" y="70" width="220" height="150" rx="10" fill="${c}"/><rect x="102" y="82" width="196" height="124" rx="4" fill="#cfe3ff"/>
        <rect x="114" y="96" width="80" height="10" rx="3" fill="#2a6fdb"/><rect x="114" y="114" width="160" height="6" rx="3" fill="#9ab"/><rect x="114" y="126" width="140" height="6" rx="3" fill="#9ab"/><rect x="114" y="150" width="70" height="40" rx="4" fill="#fff"/><rect x="194" y="150" width="70" height="40" rx="4" fill="#fff"/>
        <path d="M60 300 L90 220 L310 220 L340 300 Z" fill="${c}"/><path d="M60 300 L340 300 L330 310 L70 310 Z" fill="#00000040"/><rect x="170" y="275" width="60" height="16" rx="3" fill="#00000025"/>`,
      detalle: (c) => `<rect width="400" height="400" fill="${c}"/>${Array.from({ length: 5 }, (_, f) => Array.from({ length: 10 }, (_, k) => `<rect x="${22 + k * 36}" y="${40 + f * 44}" width="30" height="36" rx="5" fill="#2a2d33"/>`).join('')).join('')}
        <rect x="100" y="270" width="200" height="90" rx="10" fill="#00000025"/>`,
      ambiente: (c) => `${piso(260, '#a7784f')}<rect width="400" height="260" fill="#e8eef5"/><rect x="40" y="60" width="90" height="120" rx="4" fill="#fff"/><rect x="48" y="68" width="74" height="104" fill="#9cc7ea"/>
        <path d="M300 120 L340 60 L360 70 L325 125 Z" fill="#555"/><rect x="315" y="120" width="10" height="140" fill="#555"/><path d="M330 60 L380 60 L360 90 Z" fill="#ffd27a"/>
        <rect x="140" y="160" width="140" height="95" rx="6" fill="${c}"/><rect x="148" y="168" width="124" height="80" fill="#cfe3ff"/><path d="M120 262 L140 250 L280 250 L300 262 Z" fill="${c}"/>
        <rect x="70" y="225" width="26" height="30" rx="4" fill="#fff"/><path d="M96 232 q12 0 12 10 q0 10 -12 10" fill="none" stroke="#fff" stroke-width="4"/>`,
    },
    CAM: {
      frente: (c) => `${sombra(200, 360, 110)}<path d="M140 70 L170 55 Q200 80 230 55 L260 70 L330 120 L300 170 L270 150 L270 345 L130 345 L130 150 L100 170 L70 120 Z" fill="${c}" stroke="#00000025" stroke-width="2"/>
        <path d="M170 55 L200 100 L230 55 L215 50 L200 75 L185 50 Z" fill="#ffffff70"/><line x1="200" y1="100" x2="200" y2="345" stroke="#00000020" stroke-width="2"/>
        ${[130, 175, 220, 265, 310].map(y => `<circle cx="200" cy="${y}" r="4" fill="#f5f5f5" stroke="#00000030"/>`).join('')}<rect x="215" y="135" width="36" height="34" rx="3" fill="none" stroke="#00000025" stroke-width="2"/>`,
      detalle: (c) => `<rect width="400" height="400" fill="${c}"/><path d="M80 0 L200 160 L320 0" fill="none" stroke="#00000025" stroke-width="6"/><path d="M110 0 L200 120 L290 0" fill="#ffffff55"/>
        <line x1="200" y1="160" x2="200" y2="400" stroke="#00000025" stroke-width="4"/>${[220, 320].map(y => `<circle cx="200" cy="${y}" r="16" fill="#fafafa" stroke="#00000030" stroke-width="2"/><circle cx="194" cy="${y - 5}" r="3" fill="#bbb"/><circle cx="206" cy="${y + 5}" r="3" fill="#bbb"/>`).join('')}
        ${Array.from({ length: 30 }, (_, i) => `<line x1="${i * 14}" y1="0" x2="${i * 14 - 400}" y2="400" stroke="#ffffff22"/>`).join('')}`,
      ambiente: (c) => `${piso(330, '#e3dad0')}<rect width="400" height="330" fill="#f6f1ea"/><rect x="40" y="50" width="320" height="10" rx="5" fill="#8a8f98"/>
        ${[[90, '#e8e2d8'], [200, c], [310, '#c96b5a']].map(([x, col]) => `<path d="M${x} 60 v18" stroke="#555" stroke-width="3"/><path d="M${x - 45} 100 L${x} 78 L${x + 45} 100" fill="none" stroke="#555" stroke-width="3"/>
        <path d="M${x - 30} 95 L${x - 10} 88 Q${x} 100 ${x + 10} 88 L${x + 30} 95 L${x + 52} 125 L${x + 38} 140 L${x + 28} 132 L${x + 28} 250 L${x - 28} 250 L${x - 28} 132 L${x - 38} 140 L${x - 52} 125 Z" fill="${col}" stroke="#00000020"/>`).join('')}`,
    },
    PAN: {
      frente: (c) => `${sombra(200, 365, 90)}<path d="M135 50 L265 50 L280 355 L215 355 L200 150 L185 355 L120 355 Z" fill="${c}"/>
        <rect x="135" y="50" width="130" height="22" fill="#00000025"/><circle cx="200" cy="61" r="5" fill="#c9a24a"/><path d="M145 75 q25 30 45 0" fill="none" stroke="#e0b64a" stroke-width="2" stroke-dasharray="4 3"/><path d="M210 75 q25 30 45 0" fill="none" stroke="#e0b64a" stroke-width="2" stroke-dasharray="4 3"/>
        <line x1="200" y1="72" x2="200" y2="150" stroke="#e0b64a" stroke-width="2" stroke-dasharray="4 3"/>`,
      detalle: (c) => `<rect width="400" height="400" fill="${c}"/><path d="M90 80 L310 80 L300 300 Q200 350 100 300 Z" fill="#00000018" stroke="#e0b64a" stroke-width="4" stroke-dasharray="10 7"/>
        <path d="M130 150 q70 50 140 0" fill="none" stroke="#e0b64a" stroke-width="4" stroke-dasharray="10 7"/><rect x="300" y="20" width="40" height="70" rx="6" fill="#7a5b44"/><circle cx="60" cy="40" r="14" fill="#c9a24a"/>`,
      ambiente: (c) => `<rect width="400" height="400" fill="#efe7dc"/><rect x="30" y="230" width="340" height="14" fill="#8a6a50"/><rect x="30" y="110" width="340" height="14" fill="#8a6a50"/>
        ${[0, 1, 2].map(i => `<rect x="${60 + i * 105}" y="${190 - i * 4}" width="90" height="40" rx="6" fill="${[c, '#5a7fb0', '#2b3a5c'][i]}"/><line x1="${60 + i * 105}" y1="${205 - i * 4}" x2="${150 + i * 105}" y2="${205 - i * 4}" stroke="#00000025"/>`).join('')}
        ${[0, 1].map(i => `<rect x="${80 + i * 130}" y="${70}" width="100" height="40" rx="6" fill="${['#34497a', '#6d8fc0'][i]}"/>`).join('')}`,
    },
    TEN: {
      frente: (c) => `${sombra(200, 300, 150)}<path d="M60 250 Q60 180 120 170 L190 120 Q220 110 235 140 L260 190 Q330 195 345 230 L350 255 Z" fill="${c}"/>
        <path d="M50 255 L355 255 Q358 285 330 290 L70 290 Q48 288 50 255 Z" fill="#f5f5f5" stroke="#00000020"/>${[0, 1, 2, 3].map(i => `<line x1="${170 + i * 16}" y1="${140 + i * 6}" x2="${200 + i * 16}" y2="${170 + i * 6}" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`).join('')}
        <path d="M120 225 Q200 200 300 230" fill="none" stroke="#ffffff70" stroke-width="10" stroke-linecap="round"/>`,
      detalle: () => `<rect width="400" height="400" fill="#e9ecef"/><path d="M60 40 Q200 0 330 70 Q380 200 300 340 Q200 400 90 330 Q20 200 60 40 Z" fill="#f5f5f5" stroke="#bbb" stroke-width="3"/>
        ${Array.from({ length: 9 }, (_, f) => Array.from({ length: 5 }, (_, k) => `<rect x="${95 + k * 42}" y="${70 + f * 30}" width="30" height="16" rx="8" fill="#c7cbd1" transform="rotate(-12 ${110 + k * 42} ${78 + f * 30})"/>`).join('')).join('')}`,
      ambiente: (c) => `${piso(250, '#c9b79f')}<rect width="400" height="250" fill="#dfe9f2"/><rect x="250" y="40" width="110" height="160" rx="6" fill="#fff"/><rect x="258" y="48" width="94" height="144" fill="#b8d4ea"/>
        ${[[40, 330, 1], [160, 300, .85]].map(([x, y, s]) => `<g transform="translate(${x} ${y - 120 * s}) scale(${s * 0.6})">${sombra(200, 300, 150)}<path d="M60 250 Q60 180 120 170 L190 120 Q220 110 235 140 L260 190 Q330 195 345 230 L350 255 Z" fill="${c}"/><path d="M50 255 L355 255 Q358 285 330 290 L70 290 Q48 288 50 255 Z" fill="#f5f5f5"/></g>`).join('')}`,
    },
    SAR: {
      frente: () => `${sombra(170, 300, 120)}<circle cx="170" cy="200" r="115" fill="#2b2d31"/><circle cx="170" cy="200" r="98" fill="#3a3d44"/><circle cx="170" cy="200" r="70" fill="#44484f"/>
        <rect x="270" y="186" width="120" height="28" rx="14" fill="#1a1b1e" transform="rotate(-20 270 200)"/><circle cx="140" cy="165" r="30" fill="#ffffff10"/>`,
      detalle: () => `<rect width="400" height="400" fill="#3a3d44"/>${Array.from({ length: 14 }, (_, i) => `<circle cx="200" cy="200" r="${20 + i * 14}" fill="none" stroke="#ffffff0d" stroke-width="3"/>`).join('')}
        <path d="M120 210 Q110 140 190 130 Q270 120 280 200 Q290 280 200 285 Q130 290 120 210 Z" fill="#fbfbf7"/><circle cx="200" cy="205" r="38" fill="#f6b21a"/><circle cx="188" cy="194" r="10" fill="#ffd56b"/>`,
      ambiente: () => `<rect width="400" height="400" fill="#e7e2da"/><rect x="0" y="230" width="400" height="170" fill="#1f2125"/><rect x="0" y="222" width="400" height="12" fill="#b7b0a5"/>
        <circle cx="150" cy="300" r="70" fill="none" stroke="#c8403a" stroke-width="6" opacity=".8"/><circle cx="150" cy="300" r="45" fill="none" stroke="#c8403a" stroke-width="5" opacity=".6"/>
        <ellipse cx="150" cy="282" rx="85" ry="30" fill="#2b2d31"/><ellipse cx="150" cy="278" rx="70" ry="22" fill="#44484f"/><rect x="225" y="270" width="110" height="18" rx="9" fill="#1a1b1e"/>
        ${[0, 1, 2].map(i => `<path d="M${120 + i * 30} 245 q-12 -25 0 -50 q12 -25 0 -50" fill="none" stroke="#ffffffaa" stroke-width="5" stroke-linecap="round"/>`).join('')}`,
    },
    OLL: {
      frente: (c) => `${sombra(200, 340, 120)}<rect x="90" y="150" width="220" height="185" rx="22" fill="${c}"/><rect x="80" y="135" width="240" height="30" rx="12" fill="#6f757e"/>
        <rect x="170" y="100" width="60" height="38" rx="10" fill="#2a2d33"/><rect x="194" y="78" width="12" height="26" rx="5" fill="#c8403a"/>
        <rect x="300" y="140" width="80" height="20" rx="10" fill="#2a2d33"/><rect x="20" y="140" width="80" height="20" rx="10" fill="#2a2d33"/><rect x="110" y="170" width="20" height="140" rx="8" fill="#ffffff40"/>`,
      detalle: () => `<rect width="400" height="400" fill="#6f757e"/><circle cx="200" cy="200" r="120" fill="#2a2d33"/><circle cx="200" cy="200" r="40" fill="#c8403a"/>
        <rect x="190" y="60" width="20" height="70" rx="8" fill="#f2b705"/><circle cx="200" cy="200" r="12" fill="#2a2d33"/>`,
      ambiente: (c) => `<rect width="400" height="400" fill="#e7e2da"/><rect x="0" y="250" width="400" height="150" fill="#1f2125"/><rect x="0" y="242" width="400" height="12" fill="#b7b0a5"/>
        <rect x="110" y="160" width="180" height="95" rx="18" fill="${c}"/><rect x="100" y="148" width="200" height="22" rx="10" fill="#6f757e"/><rect x="180" y="120" width="40" height="30" rx="8" fill="#2a2d33"/>
        ${[0, 1, 2].map(i => `<path d="M${170 + i * 30} 115 q-10 -20 0 -40 q10 -20 0 -40" fill="none" stroke="#ffffffaa" stroke-width="5" stroke-linecap="round"/>`).join('')}`,
    },
    LIC: {
      frente: (c) => `${sombra(200, 352, 80)}<path d="M140 70 L260 70 L245 250 L155 250 Z" fill="#cfe6f5" stroke="#9fb7c8" stroke-width="3"/><rect x="132" y="55" width="136" height="22" rx="8" fill="${c}"/>
        <path d="M160 200 q40 -30 80 0 L245 250 L155 250 Z" fill="#f2a54b" opacity=".8"/><rect x="140" y="250" width="120" height="95" rx="16" fill="${c}"/>
        ${[0, 1, 2, 3].map(i => `<circle cx="${165 + i * 24}" cy="300" r="7" fill="${i === 1 ? '#f2b705' : '#8a8f98'}"/>`).join('')}`,
      detalle: (c) => `<rect width="400" height="400" fill="${c}"/>${Array.from({ length: 10 }, (_, i) => `<rect x="${40 + (i % 5) * 66}" y="${130 + Math.floor(i / 5) * 90}" width="52" height="52" rx="10" fill="${i === 3 ? '#f2b705' : '#4b5059'}"/>`).join('')}`,
      ambiente: (c) => `<rect width="400" height="400" fill="#f1ece4"/><rect x="0" y="290" width="400" height="110" fill="#8a6a50"/>
        <g transform="translate(60 40) scale(.65)"><path d="M140 70 L260 70 L245 250 L155 250 Z" fill="#cfe6f5"/><path d="M160 200 q40 -30 80 0 L245 250 L155 250 Z" fill="#e8607a"/><rect x="140" y="250" width="120" height="95" rx="16" fill="${c}"/></g>
        ${[[260, '#e8607a'], [300, '#f2a54b'], [335, '#57b894']].map(([x, col]) => `<circle cx="${x}" cy="272" r="18" fill="${col}"/>`).join('')}`,
    },
    BOLSA: {
      frente: () => `${sombra(200, 330, 100)}<path d="M120 140 L280 140 L300 320 L100 320 Z" fill="#7b61ff"/><path d="M160 140 q0 -60 40 -60 q40 0 40 60" fill="none" stroke="#333" stroke-width="8"/>`,
      detalle: () => `<rect width="400" height="400" fill="#f3e6ee"/><path d="M120 140 L280 140 L300 320 L100 320 Z" fill="#7b61ff"/>`,
      ambiente: () => `<rect width="400" height="400" fill="#eef1f4"/><path d="M120 140 L280 140 L300 320 L100 320 Z" fill="#7b61ff"/>`,
    },
  };
  const FONDOS = { frente: ['#f7f8fa', '#e9edf2'], detalle: ['#ffffff', '#f1f3f6'], ambiente: ['#ffffff', '#ffffff'] };
  let contador = 0;

  window.VISTAS = [{ id: 'frente', nombre: 'Vista frontal' }, { id: 'detalle', nombre: 'Detalle' }, { id: 'ambiente', nombre: 'En uso' }];
  window.ilustrar = function (p, vista) {
    const c = clase(p), col = colorDe(p, c), id = 'f' + (++contador);
    const dib = (D[c] && D[c][vista]) || D.BOLSA.frente;
    return `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${(p.nombre || '').replace(/"/g, '')}: ${vista}">
      ${fondo(FONDOS[vista][0], FONDOS[vista][1], id)}${dib(col)}</svg>`;
  };
})();
