import * as THREE from 'three';

// ─── Language mapping ──────────────────────────────────────────────────────
const COUNTRY_LANGUAGE_MAP = {
  // Portuguese
  BR: 'pt', PT: 'pt', AO: 'pt', MZ: 'pt', CV: 'pt', GW: 'pt', ST: 'pt', TL: 'pt',
  // Spanish
  ES: 'es', MX: 'es', AR: 'es', CO: 'es', CL: 'es', PE: 'es', UY: 'es', VE: 'es',
  BO: 'es', EC: 'es', PY: 'es', CR: 'es', CU: 'es', DO: 'es', GT: 'es', HN: 'es',
  NI: 'es', PA: 'es', SV: 'es', GQ: 'es', PH: 'es',
};

// Color scheme per language
const LANG_COLORS = {
  pt: { globe: 0x2fbf71, glow: 0x1a8a4a, badge: '#2fbf71' },
  es: { globe: 0xff8c42, glow: 0xc45e1a, badge: '#ff8c42' },
  en: { globe: 0x4f8ef7, glow: 0x2255c4, badge: '#4f8ef7' },
};

// UI strings
const TEXTS = {
  en: {
    title: 'Geolocation',
    labelCountry: 'Country',
    labelRegion: 'Region',
    labelLang: 'Language',
    labelManual: 'Override language',
    secureText: 'Secure geolocation · No data stored',
  },
  pt: {
    title: 'Geolocalização',
    labelCountry: 'País',
    labelRegion: 'Região',
    labelLang: 'Idioma',
    labelManual: 'Idioma manual',
    secureText: 'Geolocalização segura · Sem dados armazenados',
  },
  es: {
    title: 'Geolocalización',
    labelCountry: 'País',
    labelRegion: 'Región',
    labelLang: 'Idioma',
    labelManual: 'Idioma manual',
    secureText: 'Geolocalización segura · Sin datos almacenados',
  },
};

// Country centroids [lat, lng] for the location marker
const COUNTRY_COORDS = {
  BR: [-14.23, -51.92], PT: [39.39, -8.22],  AO: [-11.20, 17.87], MZ: [-18.66, 35.52],
  CV: [16.00, -24.01],  GW: [11.80, -15.18], ST: [0.18, 6.61],    TL: [-8.87, 125.72],
  ES: [40.46, -3.74],   MX: [23.63, -102.55],AR: [-38.41, -63.61],CO: [4.57, -74.29],
  CL: [-35.67, -71.54], PE: [-9.18, -75.01], UY: [-32.52, -55.76],VE: [6.42, -66.58],
  BO: [-16.29, -63.58], EC: [-1.83, -78.18], PY: [-23.44, -58.44],CR: [9.74, -83.75],
  CU: [21.52, -77.78],  DO: [18.73, -70.16], GT: [15.78, -90.23], HN: [15.19, -86.24],
  NI: [12.86, -85.20],  PA: [8.99, -79.51],  SV: [13.79, -88.89], GQ: [1.65, 10.26],
  US: [37.09, -95.71],  CA: [56.13, -106.34],GB: [55.37, -3.43],  DE: [51.16, 10.45],
  FR: [46.22, 2.21],    IT: [41.87, 12.56],  JP: [36.20, 138.25], CN: [35.86, 104.19],
  IN: [20.59, 78.96],   RU: [61.52, 105.31], AU: [-25.27, 133.77],KR: [35.90, 127.76],
  NG: [9.08, 8.67],     ZA: [-30.55, 22.93], EG: [26.82, 30.80],  MX: [23.63, -102.55],
};

// ─── Helpers ───────────────────────────────────────────────────────────────

function resolveLanguage(countryCode) {
  if (!countryCode) return 'en';
  return COUNTRY_LANGUAGE_MAP[countryCode.toUpperCase()] ?? 'en';
}

function countryFlag(code) {
  if (!code || code.length !== 2) return '🌐';
  const base = 0x1F1E6 - 65;
  const c = code.toUpperCase();
  return String.fromCodePoint(c.charCodeAt(0) + base, c.charCodeAt(1) + base);
}

function latLngToVec3(lat, lng, r = 1) {
  const phi   = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -r * Math.sin(phi) * Math.cos(theta),
     r * Math.cos(phi),
     r * Math.sin(phi) * Math.sin(theta),
  );
}

function lerpHex(from, to, t) {
  const r1 = (from >> 16) & 0xff, g1 = (from >> 8) & 0xff, b1 = from & 0xff;
  const r2 = (to   >> 16) & 0xff, g2 = (to   >> 8) & 0xff, b2 = to   & 0xff;
  const lerp = (a, b) => Math.round(a + (b - a) * t);
  return (lerp(r1, r2) << 16) | (lerp(g1, g2) << 8) | lerp(b1, b2);
}

function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

// ─── Geolocation (multi-API fallback) ────────────────────────────────────

async function fetchJSON(url, timeoutMs = 4500) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(id);
    return await res.json();
  } catch (e) {
    clearTimeout(id);
    throw e;
  }
}

async function detectLocation() {
  const apis = [
    async () => {
      const d = await fetchJSON('https://ipapi.co/json/');
      if (!d.country_code) throw new Error('no data');
      return {
        country: d.country_code,
        name: d.country_name || d.country_code,
        region: d.region || d.city || '',
        lat: d.latitude,
        lng: d.longitude,
      };
    },
    async () => {
      const d = await fetchJSON('https://ip-api.com/json/?fields=status,countryCode,country,regionName,lat,lon');
      if (d.status !== 'success' || !d.countryCode) throw new Error('no data');
      return {
        country: d.countryCode,
        name: d.country || d.countryCode,
        region: d.regionName || '',
        lat: d.lat,
        lng: d.lon,
      };
    },
    async () => {
      const d = await fetchJSON('https://ipinfo.io/json');
      if (!d.country) throw new Error('no data');
      const [lat = 0, lng = 0] = (d.loc || '0,0').split(',').map(Number);
      return {
        country: d.country,
        name: d.country,
        region: d.region || '',
        lat,
        lng,
      };
    },
  ];

  for (const api of apis) {
    try {
      return await api();
    } catch { /* try next */ }
  }

  return { country: 'US', name: 'United States', region: '', lat: 37.09, lng: -95.71 };
}

// ─── Three.js scene ────────────────────────────────────────────────────────

async function init() {
  const container = document.getElementById('app');

  const scene  = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 1000);
  camera.position.z = 3.6;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.appendChild(renderer.domElement);

  // Lighting
  scene.add(new THREE.AmbientLight(0xffffff, 0.45));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(5, 3, 5);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x8899ff, 0.35);
  rim.position.set(-4, -2, -3);
  scene.add(rim);

  // ── Detect ──
  const loc = await detectLocation();
  const { country, name, region, lat, lng } = loc;
  let lang   = localStorage.getItem('lang') || resolveLanguage(country);
  let colors = LANG_COLORS[lang];

  // ── Globe sphere ──
  const globeGeo = new THREE.SphereGeometry(1, 72, 72);
  const globeMat = new THREE.MeshStandardMaterial({
    color: colors.globe,
    roughness: 0.82,
    metalness: 0.18,
  });
  const globe = new THREE.Mesh(globeGeo, globeMat);
  scene.add(globe);

  // Subtle lat/lng grid overlay
  const gridMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    wireframe: true,
    transparent: true,
    opacity: 0.045,
  });
  globe.add(new THREE.Mesh(new THREE.SphereGeometry(1.001, 18, 18), gridMat));

  // Atmosphere shell (rendered from inside = glow from behind)
  const atmoGeo = new THREE.SphereGeometry(1.18, 64, 64);
  const atmoMat = new THREE.MeshBasicMaterial({
    color: colors.glow,
    transparent: true,
    opacity: 0.13,
    side: THREE.BackSide,
  });
  const atmosphere = new THREE.Mesh(atmoGeo, atmoMat);
  scene.add(atmosphere);

  // ── Country marker ──
  const coords = (lat != null && lng != null)
    ? [lat, lng]
    : (COUNTRY_COORDS[country] ?? [0, 0]);

  const markerPos = latLngToVec3(coords[0], coords[1], 1.015);

  const dotGeo = new THREE.SphereGeometry(0.022, 16, 16);
  const dotMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const dot = new THREE.Mesh(dotGeo, dotMat);
  dot.position.copy(markerPos);
  globe.add(dot);

  // Pulse ring around the marker
  const ringGeo = new THREE.RingGeometry(0.038, 0.052, 32);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.copy(markerPos);
  // Orient ring so its face points outward from the sphere
  ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), markerPos.clone().normalize());
  globe.add(ring);

  // Rotate globe so the marker starts roughly facing the camera
  globe.rotation.y = -coords[1] * (Math.PI / 180);

  // ── UI ──
  function paintUI(c, r, n, l) {
    const t  = TEXTS[l] ?? TEXTS.en;
    const cl = LANG_COLORS[l] ?? LANG_COLORS.en;
    const flag = countryFlag(c);

    document.getElementById('title').textContent       = t.title;
    document.getElementById('labelCountry').textContent = t.labelCountry;
    document.getElementById('labelRegion').textContent  = t.labelRegion;
    document.getElementById('labelLang').textContent    = t.labelLang;
    document.getElementById('labelManual').textContent  = t.labelManual;
    document.getElementById('secureText').textContent   = t.secureText;
    document.getElementById('country').textContent      = `${flag} ${n || c}`;
    document.getElementById('region').textContent       = r || '—';

    const badge = document.getElementById('langBadge');
    badge.textContent = l.toUpperCase();
    badge.style.background  = cl.badge + '28';
    badge.style.color       = cl.badge;
    badge.style.border      = `1px solid ${cl.badge}50`;
    badge.style.boxShadow   = `0 0 8px ${cl.badge}30`;

    const sd = document.getElementById('statusDot');
    sd.style.background = cl.badge;
    sd.style.boxShadow  = `0 0 8px ${cl.badge}`;
  }

  paintUI(country, region, name, lang);
  document.getElementById('langSelect').value = lang;

  // ── Color transition state ──
  let fromGlobe = colors.globe;
  let fromGlow  = colors.glow;
  let toGlobe   = colors.globe;
  let toGlow    = colors.glow;
  let nowGlobe  = colors.globe;
  let nowGlow   = colors.glow;
  let transT    = 1;

  document.getElementById('langSelect').addEventListener('change', (e) => {
    lang = e.target.value;
    localStorage.setItem('lang', lang);
    colors    = LANG_COLORS[lang];
    fromGlobe = nowGlobe;
    fromGlow  = nowGlow;
    toGlobe   = colors.globe;
    toGlow    = colors.glow;
    transT    = 0;
    paintUI(country, region, name, lang);
  });

  // ── Animation loop ──
  const clock = new THREE.Clock();
  let ringPulse  = 1;
  let ringDir    = 1;

  function animate() {
    requestAnimationFrame(animate);
    const dt = clock.getDelta();

    globe.rotation.y += 0.0018;

    // Smooth color transition
    if (transT < 1) {
      transT  = Math.min(1, transT + dt * 1.6);
      const t = easeOutCubic(transT);
      nowGlobe = lerpHex(fromGlobe, toGlobe, t);
      nowGlow  = lerpHex(fromGlow,  toGlow,  t);
      globeMat.color.setHex(nowGlobe);
      atmoMat.color.setHex(nowGlow);
    }

    // Pulse ring expand / contract
    ringPulse += ringDir * dt * 0.38;
    if (ringPulse > 1.75) ringDir = -1;
    if (ringPulse < 1.0)  ringDir =  1;
    ring.scale.setScalar(ringPulse);
    ringMat.opacity = 0.55 * (1 - (ringPulse - 1) / 0.75);

    renderer.render(scene, camera);
  }
  animate();

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
}

init();

export { resolveLanguage };
