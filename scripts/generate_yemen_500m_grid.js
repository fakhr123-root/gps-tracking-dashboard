#!/usr/bin/env node
/**
 * Generates a fine-grained 500m x 500m (neighborhood/alley level) grid blueprint
 * covering ALL 21 Yemen governorates' populated urban zones & major towns.
 * - Saves full grid to data/yemen_neighborhood_squares_db.json
 * - Syncs grid blueprint summary to Supabase central store (if configured)
 * - Exports an executive Excel review sheet to C:\Users\Owner\Downloads\مخطط_مربعات_حارات_اليمن_500م.xlsx
 * Does NOT start scanning — awaits user review & approval first!
 */
const fs = require('fs');
const path = require('path');
const ExcelJS = require('C:\\Users\\Owner\\.gemini\\antigravity\\brain\\65de0114-0160-462a-9c5a-24bd66439131\\scratch\\xlsx_audit\\node_modules\\exceljs');

const PROJECT_DIR = 'C:\\Users\\Owner\\.gemini\\antigravity\\scratch\\google_maps_3d_extractor';
const GRID_DB_OUT = path.join(PROJECT_DIR, 'data', 'yemen_neighborhood_squares_db.json');
const SUPA_CFG_FILE = path.join(PROJECT_DIR, 'supabase_config.json');
const EXCEL_PREVIEW_OUT = 'C:\\Users\\Owner\\Downloads\\مخطط_مربعات_حارات_اليمن_500م.xlsx';

const SQUARE_SIZE_KM = 0.5; // 500m x 500m (حارة حارة)

// Comprehensive populated urban zones across ALL 21 Yemen governorates
const YEMEN_21_GOV_ZONES = [
  { gov: 'صنعاء', code: 'SANAA', zones: [
    { name: 'أمانة العاصمة (صنعاء الكبرى)', bbox: [15.25, 44.11, 15.48, 44.29] },
    { name: 'ضواحي صنعاء (بني حشيش/همدان/سنحان)', bbox: [15.18, 44.05, 15.25, 44.32] }
  ]},
  { gov: 'عدن', code: 'ADEN', zones: [
    { name: 'عدن الكبرى (كريتر/المعلا/التواهي/خورمكسر/المنصورة/الشيخ عثمان/دار سعد)', bbox: [12.76, 44.94, 12.91, 45.06] },
    { name: 'البريقة وإنماء والشعب', bbox: [12.74, 44.83, 12.87, 44.94] }
  ]},
  { gov: 'تعز', code: 'TAIZ', zones: [
    { name: 'مدينة تعز والحوبان', bbox: [13.53, 43.96, 13.66, 44.14] },
    { name: 'التربة (الحجرية)', bbox: [13.19, 44.10, 13.24, 44.15] },
    { name: 'المخا', bbox: [13.29, 43.23, 13.34, 43.28] }
  ]},
  { gov: 'إب', code: 'IBB', zones: [
    { name: 'مدينة إب وجبلة', bbox: [13.91, 44.12, 14.03, 44.22] },
    { name: 'القاعدة', bbox: [13.74, 44.12, 13.79, 44.17] },
    { name: 'يريم', bbox: [14.28, 44.35, 14.32, 44.40] }
  ]},
  { gov: 'ذمار', code: 'DHAMAR', zones: [
    { name: 'مدينة ذمار', bbox: [14.50, 44.36, 14.59, 44.45] },
    { name: 'معبر', bbox: [14.77, 44.27, 14.82, 44.32] }
  ]},
  { gov: 'الحديدة', code: 'HODEIDAH', zones: [
    { name: 'مدينة الحديدة', bbox: [14.74, 42.92, 14.86, 43.02] },
    { name: 'باجل', bbox: [15.04, 43.26, 15.09, 43.31] },
    { name: 'زبيد وبيت الفقيه', bbox: [14.18, 43.29, 14.23, 43.34] }
  ]},
  { gov: 'حضرموت', code: 'HADHRAMAUT', zones: [
    { name: 'المكلا وفوة والشحر', bbox: [14.48, 49.05, 14.60, 49.21] },
    { name: 'سيئون وتريم والقطن', bbox: [15.90, 48.74, 16.07, 49.02] }
  ]},
  { gov: 'مأرب', code: 'MARIB', zones: [
    { name: 'مدينة مأرب', bbox: [15.42, 45.28, 15.50, 45.38] }
  ]},
  { gov: 'عمران', code: 'AMRAN', zones: [
    { name: 'مدينة عمران وريدة', bbox: [15.62, 43.90, 15.70, 43.99] }
  ]},
  { gov: 'حجة', code: 'HAJJAH', zones: [
    { name: 'مدينة حجة', bbox: [15.66, 43.57, 15.73, 43.65] },
    { name: 'عبس وحرض', bbox: [15.98, 43.17, 16.04, 43.23] }
  ]},
  { gov: 'صعدة', code: 'SAADA', zones: [
    { name: 'مدينة صعدة', bbox: [16.90, 43.72, 16.98, 43.81] }
  ]},
  { gov: 'البيضاء', code: 'BAYDA', zones: [
    { name: 'مدينة البيضاء', bbox: [13.96, 45.53, 14.02, 45.60] },
    { name: 'رداع', bbox: [14.39, 44.81, 14.45, 44.87] }
  ]},
  { gov: 'شبوة', code: 'SHABWA', zones: [
    { name: 'عتق', bbox: [14.50, 46.80, 14.57, 46.87] },
    { name: 'بيحان وعزان', bbox: [14.77, 45.70, 14.82, 45.75] }
  ]},
  { gov: 'لحج', code: 'LAHJ', zones: [
    { name: 'الحوطة وتبن والفيوش', bbox: [12.98, 44.84, 13.10, 44.93] }
  ]},
  { gov: 'أبين', code: 'ABYAN', zones: [
    { name: 'زنجبار وجعار والكود', bbox: [13.09, 45.27, 13.25, 45.41] }
  ]},
  { gov: 'الضالع', code: 'DHALE', zones: [
    { name: 'الضالع وقعطبة', bbox: [13.66, 44.68, 13.74, 44.77] },
    { name: 'دمت', bbox: [14.08, 44.66, 14.13, 44.71] }
  ]},
  { gov: 'المهرة', code: 'MAHRA', zones: [
    { name: 'الغيضة', bbox: [16.17, 52.14, 16.25, 52.23] }
  ]},
  { gov: 'المحويت', code: 'MAHWIT', zones: [
    { name: 'مدينة المحويت وشبام كوكبان', bbox: [15.44, 43.51, 15.50, 43.58] }
  ]},
  { gov: 'ريمة', code: 'RAYMAH', zones: [
    { name: 'الجبين وكسمة', bbox: [14.64, 43.67, 14.73, 43.77] }
  ]},
  { gov: 'الجوف', code: 'JAWF', zones: [
    { name: 'الحزم والغيل والمتون', bbox: [16.12, 44.71, 16.22, 44.85] }
  ]},
  { gov: 'سقطرى', code: 'SOCOTRA', zones: [
    { name: 'حديبو وقلنسية', bbox: [12.61, 53.98, 12.68, 54.06] }
  ]}
];

function build500mSquaresForZone(govName, govCode, zoneName, bbox, startSeq) {
  const [minLat, minLng, maxLat, maxLng] = bbox;
  const stepLat = SQUARE_SIZE_KM / 111.0;
  const midLatRad = ((minLat + maxLat) / 2) * Math.PI / 180;
  const stepLng = SQUARE_SIZE_KM / (111.0 * Math.max(0.2, Math.cos(midLatRad)));

  const rows = Math.max(1, Math.ceil((maxLat - minLat) / stepLat));
  const cols = Math.max(1, Math.ceil((maxLng - minLng) / stepLng));
  const squares = [];
  let seq = startSeq;

  for (let r = 0; r < rows; r++) {
    const la1 = minLat + r * stepLat;
    const la2 = Math.min(maxLat, la1 + stepLat);
    for (let c = 0; c < cols; c++) {
      const ln1 = minLng + c * stepLng;
      const ln2 = Math.min(maxLng, ln1 + stepLng);
      seq++;
      squares.push({
        id: `YE_${govCode}_${String(seq).padStart(4, '0')}`,
        gov: govName,
        zone: zoneName,
        row: r + 1,
        col: c + 1,
        minLat: Number(la1.toFixed(6)),
        minLng: Number(ln1.toFixed(6)),
        maxLat: Number(la2.toFixed(6)),
        maxLng: Number(ln2.toFixed(6)),
        centerLat: Number(((la1 + la2) / 2).toFixed(6)),
        centerLng: Number(((ln1 + ln2) / 2).toFixed(6)),
        sizeMeters: 500,
        status: 'pending',
        placesFound: 0
      });
    }
  }
  return { squares, rows, cols, areaKm2: Number((rows * cols * SQUARE_SIZE_KM * SQUARE_SIZE_KM).toFixed(1)) };
}

(async () => {
  const allSquares = [];
  const govSummaries = [];

  for (const g of YEMEN_21_GOV_ZONES) {
    let govSeq = 0;
    let govSquares = 0;
    let govArea = 0;
    const zoneDetails = [];

    for (const z of g.zones) {
      const res = build500mSquaresForZone(g.gov, g.code, z.name, z.bbox, govSeq);
      govSeq += res.squares.length;
      govSquares += res.squares.length;
      govArea += res.areaKm2;
      allSquares.push(...res.squares);
      zoneDetails.push(`${z.name} (${res.rows}×${res.cols} = ${res.squares.length} مربع)`);
    }
    govSummaries.push({
      gov: g.gov,
      code: g.code,
      zonesCount: g.zones.length,
      zonesText: zoneDetails.join(' | '),
      squaresCount: govSquares,
      areaKm2: Number(govArea.toFixed(1)),
      squareSize: '500م × 500م'
    });
  }

  const dbPayload = {
    version: '1.0',
    createdAt: new Date().toISOString(),
    squareSizeMeters: 500,
    totalGovernorates: govSummaries.length,
    totalSquares: allSquares.length,
    status: 'ready_for_review',
    governorateSummary: govSummaries,
    squares: allSquares
  };

  // 1. Save full grid blueprint to local database
  fs.writeFileSync(GRID_DB_OUT, JSON.stringify(dbPayload, null, 2), 'utf8');

  // 2. Sync grid blueprint summary to Supabase central database
  let supaSynced = false;
  try {
    if (fs.existsSync(SUPA_CFG_FILE)) {
      const cfg = JSON.parse(fs.readFileSync(SUPA_CFG_FILE, 'utf8'));
      const url = String(cfg.url || '').replace(/\/+$/, '');
      const key = String(cfg.serviceRoleKey || cfg.anonKey || '').trim();
      if (url && key) {
        const row = [{
          id: 'yemen_grid_squares_blueprint',
          payload: {
            createdAt: dbPayload.createdAt,
            squareSizeMeters: 500,
            totalGovernorates: dbPayload.totalGovernorates,
            totalSquares: dbPayload.totalSquares,
            status: 'ready_for_review',
            governorateSummary: govSummaries
          },
          updated_at: new Date().toISOString()
        }];
        const res = await fetch(`${url}/rest/v1/georadar_central_state?on_conflict=id`, {
          method: 'POST',
          headers: {
            'apikey': key,
            'Authorization': `Bearer ${key}`,
            'Content-Type': 'application/json',
            'Prefer': 'resolution=merge-duplicates,return=minimal'
          },
          body: JSON.stringify(row)
        });
        supaSynced = res.ok;
      }
    }
  } catch (_) {}

  // 3. Export human-readable Excel blueprint for user review
  const wb = new ExcelJS.Workbook();
  const wsSum = wb.addWorksheet('ملخص مربعات المحافظات', { views: [{ rightToLeft: true }] });
  wsSum.columns = [
    { header: '#', key: 'idx', width: 6 },
    { header: 'المحافظة', key: 'gov', width: 14 },
    { header: 'عدد المربعات (500م × 500م)', key: 'squaresCount', width: 24 },
    { header: 'المساحة الحضرية (كم²)', key: 'areaKm2', width: 20 },
    { header: 'توزيع النطاقات والمدن (صفوف × أعمدة)', key: 'zonesText', width: 70 }
  ];
  wsSum.getRow(1).font = { bold: true };
  govSummaries.forEach((g, i) => wsSum.addRow({ idx: i + 1, ...g }));
  wsSum.addRow({
    idx: 'الإجمالي',
    gov: 'اليمن (21 محافظة)',
    squaresCount: allSquares.length,
    areaKm2: Number(govSummaries.reduce((a, b) => a + b.areaKm2, 0).toFixed(1)),
    zonesText: `إجمالي ${allSquares.length.toLocaleString()} مربع حارة بدقة 500م × 500م جاهز للمراجعة قبل البدء`
  }).font = { bold: true };

  const wsAll = wb.addWorksheet('جدول جميع المربعات', { views: [{ rightToLeft: true }] });
  wsAll.columns = [
    { header: 'رقم المربع (ID)', key: 'id', width: 18 },
    { header: 'المحافظة', key: 'gov', width: 13 },
    { header: 'النطاق / المدينة', key: 'zone', width: 32 },
    { header: 'صف', key: 'row', width: 7 },
    { header: 'عمود', key: 'col', width: 7 },
    { header: 'مركز العرض (Lat)', key: 'centerLat', width: 15 },
    { header: 'مركز الطول (Lng)', key: 'centerLng', width: 15 },
    { header: 'حجم المربع', key: 'sizeMeters', width: 12 },
    { header: 'الحالة', key: 'status', width: 12 },
    { header: 'رابط موقع المربع على الخريطة', key: 'mapUrl', width: 42 }
  ];
  wsAll.getRow(1).font = { bold: true };
  for (const sq of allSquares) {
    wsAll.addRow({
      ...sq,
      sizeMeters: '500م × 500م',
      status: 'جاهز للمسح',
      mapUrl: `https://www.google.com/maps?q=${sq.centerLat},${sq.centerLng}`
    });
  }
  await wb.xlsx.writeFile(EXCEL_PREVIEW_OUT);

  console.log(JSON.stringify({
    savedLocalDb: GRID_DB_OUT,
    savedExcelPreview: EXCEL_PREVIEW_OUT,
    supabaseSynced: supaSynced,
    totalGovernorates: govSummaries.length,
    totalSquares: allSquares.length,
    totalAreaKm2: Number(govSummaries.reduce((a, b) => a + b.areaKm2, 0).toFixed(1)),
    govSummaries
  }, null, 2));
})();
