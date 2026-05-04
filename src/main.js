import * as THREE from 'three';

const COUNTRY_LANGUAGE_MAP = {
  BR: 'pt', PT: 'pt', AO: 'pt', MZ: 'pt',
  ES: 'es', MX: 'es', AR: 'es', CO: 'es', CL: 'es', PE: 'es', UY: 'es', VE: 'es', BO: 'es', EC: 'es', PY: 'es', CR: 'es', CU: 'es', DO: 'es', GT: 'es', HN: 'es', NI: 'es', PA: 'es', SV: 'es',
};

const TEXTS = {
  en: { title: 'Language by country', country: 'Detected country', language: 'Active language', label: 'Manual language:' },
  pt: { title: 'Idioma por país', country: 'País detectado', language: 'Idioma ativo', label: 'Idioma manual:' },
  es: { title: 'Idioma por país', country: 'País detectado', language: 'Idioma activo', label: 'Idioma manual:' },
};

function resolveLanguage(countryCode) {
  if (!countryCode) return 'en';
  return COUNTRY_LANGUAGE_MAP[countryCode.toUpperCase()] ?? 'en';
}

async function detectCountry() {
  try {
    const res = await fetch('https://ipapi.co/json/');
    const json = await res.json();
    return json.country_code ?? 'US';
  } catch {
    return 'US';
  }
}

function paintUI(countryCode, lang) {
  const t = TEXTS[lang];
  document.getElementById('title').textContent = t.title;
  document.getElementById('country').textContent = `${t.country}: ${countryCode}`;
  document.getElementById('language').textContent = `${t.language}: ${lang.toUpperCase()}`;
  document.getElementById('label').textContent = t.label;
  document.getElementById('langSelect').value = lang;
}

function colorByLanguage(lang) {
  if (lang === 'pt') return 0x2fbf71;
  if (lang === 'es') return 0xff8c42;
  return 0x4f8ef7;
}

async function init() {
  const container = document.getElementById('app');
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
  camera.position.z = 3;

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.appendChild(renderer.domElement);

  scene.add(new THREE.AmbientLight(0xffffff, 0.7));
  const light = new THREE.DirectionalLight(0xffffff, 1.1);
  light.position.set(2, 2, 2);
  scene.add(light);

  const countryCode = await detectCountry();
  let lang = localStorage.getItem('lang') || resolveLanguage(countryCode);

  const globeGeometry = new THREE.SphereGeometry(1, 64, 64);
  const globeMaterial = new THREE.MeshStandardMaterial({
    color: colorByLanguage(lang),
    roughness: 0.9,
    metalness: 0.1,
  });
  const globe = new THREE.Mesh(globeGeometry, globeMaterial);
  scene.add(globe);

  paintUI(countryCode, lang);
  const langSelect = document.getElementById('langSelect');
  langSelect.addEventListener('change', (e) => {
    lang = e.target.value;
    localStorage.setItem('lang', lang);
    globe.material.color.setHex(colorByLanguage(lang));
    paintUI(countryCode, lang);
  });

  function animate() {
    requestAnimationFrame(animate);
    globe.rotation.y += 0.003;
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
