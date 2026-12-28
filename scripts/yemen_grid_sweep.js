#!/usr/bin/env node
/**
 * GeoRadar Automated Yemen 21-Governorate Neighborhood Grid-Square Sweep Engine
 * - Divides every populated urban zone across all 21 Yemen governorates into 1km x 1km squares
 * - Sweeps square-by-square against local GeoRadar engine (http://127.0.0.1:3000/api/search)
 * - Auto-persists progress checkpoint to data/yemen_grid_checkpoint.json (resumable anytime)
 * - Every newly discovered place is automatically deduplicated & saved into data/sanaa_real_index.json
 */
const fs = require('fs');
const path = require('path');
const http = require('http');

const CHECKPOINT_FILE = path.join(__dirname, '..', 'data', 'yemen_grid_checkpoint.json');
const SERVER_HOST = process.env.GEORADAR_LOCAL_URL || 'http://127.0.0.1:3000';
const STEP_KM = parseFloat(process.argv.find(a => a.startsWith('--step='))?.split('=')[1] || '1.0') || 1.0;
const ONLY_GOV = (process.argv.find(a => a.startsWith('--gov='))?.split('=')[1] || '').trim();

// Ordered from lowest-coverage governorates first so every run maximizes new Yemen coverage immediately!
const YEMEN_URBAN_ZONES = [
  { id: 'jawf', name: 'الجوف', label: 'الجوف (الحزم والغيل)', bbox: [16.12, 44.72, 16.22, 44.85] },
  { id: 'socotra', name: 'سقطرى', label: 'سقطرى (حديبو)', bbox: [12.61, 53.98, 12.68, 54.06] },
  { id: 'mahra', name: 'المهرة', label: 'المهرة (الغيضة)', bbox: [16.17, 52.14, 16.25, 52.23] },
  { id: 'abyan', name: 'أبين', label: 'أبين (زنجبار وجعار)', bbox: [13.10, 45.27, 13.25, 45.41] },
  { id: 'hajjah', name: 'حجة', label: 'حجة', bbox: [15.66, 43.57, 15.73, 43.65] },
  { id: 'mahwit', name: 'المحويت', label: 'المحويت', bbox: [15.44, 43.51, 15.50, 43.58] },
  { id: 'lahj', name: 'لحج', label: 'لحج (الحوطة وتبن)', bbox: [13.02, 44.84, 13.10, 44.93] },
  { id: 'shabwa', name: 'شبوة', label: 'شبوة (عتق)', bbox: [14.50, 46.80, 14.57, 46.87] },
  { id: 'raymah', name: 'ريمة', label: 'ريمة (الجبين)', bbox: [14.65, 43.68, 14.72, 43.76] },
  { id: 'bayda', name: 'البيضاء', label: 'البيضاء (ورداع)', bbox: [13.96, 45.53, 14.02, 45.60] },
  { id: 'saada', name: 'صعدة', label: 'صعدة', bbox: [16.90, 43.72, 16.98, 43.81] },
  { id: 'amran', name: 'عمران', label: 'عمران', bbox: [15.62, 43.90, 15.70, 43.99] },
  { id: 'dhale', name: 'الضالع', label: 'الضالع', bbox: [13.66, 44.70, 13.73, 44.77] },
  { id: 'marib', name: 'مأرب', label: 'مأرب', bbox: [15.42, 45.28, 15.50, 45.38] },
  { id: 'hodeidah', name: 'الحديدة', label: 'الحديدة', bbox: [14.74, 42.92, 14.86, 43.02] },
  { id: 'mukalla', name: 'حضرموت', label: 'حضرموت (المكلا)', bbox: [14.50, 49.08, 14.60, 49.20] },
  { id: 'seiyun', name: 'حضرموت', label: 'حضرموت (سيئون وتريم)', bbox: [15.90, 48.72, 16.07, 49.02] },
  { id: 'dhamar', name: 'ذمار', label: 'ذمار', bbox: [14.50, 44.36, 14.59, 44.45] },
  { id: 'aden', name: 'عدن', label: 'عدن', bbox: [12.76, 44.86, 12.90, 45.06] },
  { id: 'ibb', name: 'إب', label: 'إب (المدينة وجبلة)', bbox: [13.91, 44.12, 14.03, 44.22] },
  { id: 'taiz', name: 'تعز', label: 'تعز (المدينة والحوبان)', bbox: [13.53, 43.96, 13.66, 44.14] },
  { id: 'sanaa', name: 'صنعاء', label: 'صنعاء (أمانة العاصمة)', bbox: [15.26, 44.12, 15.47, 44.28] }
];

function buildSquares(zone, stepKm) {
  const [minLat, minLng, maxLat, maxLng] = zone.bbox;
  const stepLat = stepKm / 111.0;
  const midLatRad = ((minLat + maxLat) / 2) * Math.PI / 180;
  const stepLng = stepKm / (111.0 * Math.max(0.2, Math.cos(midLatRad)));
  const out = [];
  let idx = 0;
  for (let la = minLat; la < maxLat; la += stepLat) {
    for (let ln = minLng; ln < maxLng; ln += stepLng) {
      const la2 = Math.min(maxLat, la + stepLat);
      const ln2 = Math.min(maxLng, ln + stepLng);
      out.push({
        key: `${zone.id}_${idx++}`,
        zoneId: zone.id,
        gov: zone.name,
        label: zone.label,
        lat: Number(((la + la2) / 2).toFixed(6)),
        lng: Number(((ln + ln2) / 2).toFixed(6)),
        radiusKm: Number(Math.max(0.45, stepKm * 0.72).toFixed(2))
      });
    }
  }
  return out;
}

function loadCheckpoint() {
  try {
    if (fs.existsSync(CHECKPOINT_FILE)) {
      return JSON.parse(fs.readFileSync(CHECKPOINT_FILE, 'utf8'));
    }
  } catch (_) {}
  return { completedKeys: {}, totalDiscoveredEvents: 0, updatedAt: null };
}

function saveCheckpoint(cp) {
  try {
    cp.updatedAt = new Date().toISOString();
    fs.mkdirSync(path.dirname(CHECKPOINT_FILE), { recursive: true });
    fs.writeFileSync(CHECKPOINT_FILE, JSON.stringify(cp, null, 2), 'utf8');
  } catch (_) {}
}

function scanSquareViaApi(sq) {
  return new Promise((resolve) => {
    const qs = new URLSearchParams({
      query: '',
      location: sq.gov,
      circleLat: String(sq.lat),
      circleLng: String(sq.lng),
      circleRadiusKm: String(sq.radiusKm),
      lang: 'ar',
      concurrency: '4'
    });
    const url = `${SERVER_HOST}/api/search?${qs.toString()}`;
    let count = 0;
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve(count);
    };
    const timer = setTimeout(() => {
      try { req.destroy(); } catch (_) {}
      finish();
    }, 28000);

    const req = http.get(url, (res) => {
      res.on('data', (chunk) => {
        const s = chunk.toString();
        const m = s.match(/"name":/g);
        if (m) count += m.length;
        if (s.includes('event: done') || s.includes('event: complete')) {
          clearTimeout(timer);
          try { req.destroy(); } catch (_) {}
          finish();
        }
      });
      res.on('end', () => { clearTimeout(timer); finish(); });
      res.on('error', () => { clearTimeout(timer); finish(); });
    });
    req.on('error', () => { clearTimeout(timer); finish(); });
  });
}

(async () => {
  const zones = ONLY_GOV
    ? YEMEN_URBAN_ZONES.filter(z => z.id === ONLY_GOV || z.name === ONLY_GOV)
    : YEMEN_URBAN_ZONES;

  const allSquares = zones.flatMap(z => buildSquares(z, STEP_KM));
  const cp = loadCheckpoint();
  const remaining = allSquares.filter(sq => !cp.completedKeys[sq.key]);

  console.log(`==========================================================`);
  console.log(`🟦 Yemen Neighborhood Grid-Square Sweep (${STEP_KM}km x ${STEP_KM}km)`);
  console.log(`📊 Zones: ${zones.length} | Total Squares: ${allSquares.length} | Remaining: ${remaining.length}`);
  console.log(`==========================================================`);

  let doneCount = allSquares.length - remaining.length;
  for (const sq of remaining) {
    const found = await scanSquareViaApi(sq);
    doneCount++;
    cp.completedKeys[sq.key] = { found, at: new Date().toISOString() };
    cp.totalDiscoveredEvents = (cp.totalDiscoveredEvents || 0) + found;
    saveCheckpoint(cp);
    console.log(`[${doneCount}/${allSquares.length}] ${sq.label} (${sq.lat}, ${sq.lng}) -> ${found} places`);
  }

  console.log(`✅ Yemen Grid-Square Sweep complete! Total scanned squares: ${allSquares.length}`);
})();
