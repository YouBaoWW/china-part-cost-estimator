// Published prices of real parts and of worked examples, compared with this calculation. Prices without freight and tax, in USD per piece unless cur says CNY.
// Every third part of a list (used: false) was left out when the rates were fitted, and is only used to test them. The rule: parts in the order of this file, numbers 3, 6, 9 ...
// fit: true marks prices that set a rate, whatever their number in the list.
// Outside size and price come from the page. Fill, bends and hole counts that the page does not give are read from its picture or assumed; see "guess".
import { RATES } from './cost-rates.mjs';
import { valueOf } from './cost-consts.mjs';
import { partCost, withRange } from './cost-model.mjs';
import { fromForm } from './cost-parts.mjs';
import { partBox } from './cost-ship.mjs';

const FX = 6.704,
  JPY = 156.36,
  y = (v) => v / JPY; // JPY for one USD on December 29, 2025, reference rate of the European Central Bank
const sheet = (material, w, h, t, x = {}) => {
  const { cut, pierces, holes = 0, d = 5, bends = 0, volume, ...o } = x;
  return () => {
    const p = fromForm({ name: 'c', kind: 'sheet', w, h, t, holes, d, bends });
    if (cut) Object.assign(p.geo.sheet, { cut, pierces });
    if (volume) p.geo.sheet.area = volume / t;
    return Object.assign(p, { material, bends }, o);
  };
};
const mill =
  (material, w, h, z, fill, holes, setups, x = {}) =>
  () =>
    Object.assign(fromForm({ name: 'c', kind: 'mill', w, h, z, fill, holes, setups }), { material }, x);
const turn =
  (material, d, l, fill, x = {}) =>
  () =>
    Object.assign(fromForm({ name: 'c', kind: 'turn', d, l, fill }), { material }, x);
const block =
    (kind) =>
    (material, w, h, z, cm3, x = {}) =>
    () => {
      const p = fromForm({ name: 'c', kind, w, h, z, fill: Math.min(100, (cm3 * 1e5) / (w * h * z)) });
      return Object.assign(p, { material }, x);
    },
  print = block('print'),
  cast = block('vcast'),
  mold = block('mold');
const acrylic =
  (w, h, t, x = {}) =>
  () =>
    Object.assign(fromForm({ name: 'c', kind: 'laser', w, h, t, holes: 0, d: 5, bends: 0 }), { material: 'PMMA' }, x);
const gram = (material, w, h, z, g, rho) => () => {
  const p = print(material, w, h, z, g / rho)();
  p.geo.volume = (g / rho) * 1000;
  return p;
};
const FN = 'https://www.fabnow3d.com/blog/3d-printing-price-examples/',
  DAL =
    'https://github.com/vertical-cloud-lab/digital-alloy-lab/blob/758494c2500b744740746a5133287eba22c0d43d/desktop-lpbf/pareto/outsourced-parts/out/jlccnc/jlccnc_dec12.json';
const B = 'https://banjinquan.com/guides/',
  JC = 'https://www.jazzcaster.com/diypedal/jlccnc-order-sample/',
  JC2 = 'https://www.jazzcaster.com/diypedal/jlccnc-order-sample-no2/',
  JCP = 'https://www.jazzcaster.com/diypedal/jnccnc-order-guitar-pick-guard/',
  KO = 'https://www.komacut.com/blog/sheet-metal-fabrication-cost-guide/',
  OI = 'https://note.com/oikymt/n/n820533afad05',
  HG = 'https://homemadegarbage.com/robottrip14',
  T23 = 'https://note.com/t23/n/n923cbcb565b2',
  G3 = 'https://www.get3dprints.com/guides/compare-3d-printing-services',
  NA = 'https://www.naitetech.com/cnc-machining-order-quantity-cost.html',
  FI = 'https://firmfg.com/',
  QZ = 'https://yatte-miyo.com/qazikat/';
const xp = 'https://www.xiao-pi.com/portal/article/index.html?id=152&cid=6',
  qdj = 'https://qdj-prototype.com/?p=20600',
  wmt = 'https://www.szvmt.com/articles/jmlcnc.html';
const komacut = (x, m = 'SPCC') => sheet(m, 200, 120, 2, { holes: 4, d: 6.5, bends: 2, ...x }),
  upper = (m, x) => sheet(m, 190, 85, 3, { holes: 11, d: 8, bends: 4, volume: 47602, ...x }),
  lower = (x) => sheet('A5052', 174, 102, 3, { holes: 4, d: 3.5, bends: 2, volume: 52853, ...x }),
  small = (m, x) => sheet(m, 165, 70, 2, { holes: 8, d: 8, bends: 4, volume: 22904, ...x }),
  guard = (x) => sheet('A5052', 287.9, 218.6, 3.17, { cut: 1700, pierces: 12, volume: 99526, ...x }),
  disc = (x) => mill('A6061', 24, 24, 6.6, 34, 5, 2, x),
  plate = (z) => (m, cm3, x) => print(m, 79, 36, z, cm3, x),
  thin = plate(2),
  thick = plate(10);
// [seller, process, part, source, build, { pieces: price or [low, high] }, { cur, guess, day }]
export const PARTS = [
  [
    'factory',
    'sheet',
    'mild steel 200 × 120 × 2 mm, 4 holes, 2 bends',
    KO,
    komacut({}),
    { 1: 30.82, 10: 5.31, 25: 3.5, 100: 2.51, 500: 2.14, 1000: 2.08 },
  ],
  ['factory', 'sheet', 'the same, no bends', KO, komacut({ bends: 0 }), { 1: 22.71, 25: 1.71, 500: 0.79 }],
  ['factory', 'sheet', 'the same, 1 bend', KO, komacut({ bends: 1 }), { 1: 30.0, 25: 2.86, 500: 1.6 }],
  ['factory', 'sheet', 'the same, 4 bends', KO, komacut({ bends: 4 }), { 1: 32.23, 25: 4.3, 500: 2.8 }],
  ['factory', 'sheet', 'the same, 2 bends, 4 countersinks', KO, komacut({ sinks: 4 }), { 1: 48.55, 25: 4.61, 500: 2.6 }],
  ['factory', 'sheet', 'the same in 5052', KO, komacut({}, 'A5052'), { 1: 35.92, 25: 3.69, 100: 2.56, 500: 2.16 }],
  ['factory', 'sheet', 'the same in stainless 304', KO, komacut({}, 'S304'), { 1: 38.68, 25: 4.79, 100: 3.53, 500: 3.05 }],
  ['factory', 'sheet', 'the same in mild steel, zinc', KO, komacut({ finish: 'zinc' }), { 25: 3.97, 500: 2.57 }],
  ['factory', 'sheet', 'the same in mild steel, powder coat', KO, komacut({ finish: 'powder' }), { 25: 4.79, 500: 3.26 }],
  ['factory', 'sheet', 'the same in 5052, clear anodize', KO, komacut({ finish: 'anod' }, 'A5052'), { 25: 4.88, 500: 3.13 }],
  [
    'factory',
    'sheet',
    'mild steel 400 × 300 × 2 mm, 14 holes, 4 bends',
    B + 'sheet-metal-dfm-10-rules-51-quotes',
    sheet('SPCC', 400, 300, 2, { cut: 1500, pierces: 15, bends: 4 }),
    { 20: 31.7 },
    { cur: 'CNY' },
  ],
  [
    'factory',
    'sheet',
    'the same with 8 holes and 2 bends',
    B + 'sheet-metal-dfm-10-rules-51-quotes',
    sheet('SPCC', 400, 300, 2, { cut: 1100, pierces: 9, bends: 2 }),
    { 20: 24.69 },
    { cur: 'CNY' },
  ],
  [
    'factory',
    'sheet',
    'mild steel 300 × 200 × 3 mm, 4 holes, 2 bends',
    B + 'laser-cutting-price-report-2026-11',
    sheet('SPCC', 300, 200, 3, { cut: 1100, pierces: 5, bends: 2 }),
    { 1: 70.8, 10: 20.96, 50: 17.05, 200: 15.58, 1000: 15.43 },
    { cur: 'CNY' },
  ],
  [
    'factory',
    'sheet',
    'mild steel 300 × 200 × 2 mm, 8 holes, 2 bends, powder coat',
    B + 'sheet-metal-cost-breakdown',
    sheet('SPCC', 300, 200, 2, { cut: 1600, pierces: 9, bends: 2, finish: 'powder' }),
    { 500: 15.1 },
    { cur: 'CNY' },
  ],
  [
    'factory',
    'sheet',
    'mild steel 300 × 200 × 1.5 mm, 8 bends, powder coat',
    B + 'sheet-metal-material-selection',
    sheet('SPCC', 300, 200, 1.5, { cut: 1150, pierces: 5, bends: 8, finish: 'powder' }),
    { 100: [22.1, 26.5] },
    { cur: 'CNY' },
  ],
  [
    'factory',
    'sheet',
    '5052 300 × 200 × 2 mm, 2 bends, clear anodize',
    B + 'sheet-metal-material-selection',
    sheet('A5052', 300, 200, 2, { cut: 900, pierces: 5, bends: 2, finish: 'anod' }),
    { 500: [19.5, 23.0] },
    { cur: 'CNY' },
  ],
  [
    'factory',
    'sheet',
    'mild steel 500 × 400 × 1.5 mm, 8 holes, 4 bends, 6 spot welds, powder coat',
    B + 'sheet-metal-quotation-formula',
    sheet('SPCC', 500, 400, 1.5, { cut: 1800, pierces: 9, bends: 4, finish: 'powder', spots: 6 }),
    { 100: 35.32 },
    { cur: 'CNY' },
  ],

  [
    'online_platform',
    'sheet',
    'pedal shell 96 × 84 × 42 mm, 3 mm, 5052 and mild steel, no finish',
    JC,
    upper('A5052'),
    { 1: [y(916), y(993)] },
    { guess: 'flat size from the volume, 4 bends and 11 holes from the picture' },
  ],
  [
    'online_platform',
    'sheet',
    'the same in 5052, powder coat',
    JC,
    upper('A5052', { finish: 'powder' }),
    { 1: y(1304), 2: y(858.5), 5: y(649), 10: y(524.5), 20: y(486.3), 30: y(459.5), 50: y(467.5) },
    { guess: 'as above' },
  ],
  [
    'online_platform',
    'sheet',
    'lower shell 101.6 × 91 × 45.5 mm, 3 mm, 5052, 4 holes',
    JC,
    lower(),
    { 1: y(760), 3: y(470.7) },
    { guess: 'flat size from the volume, 2 bends from "U shape"' },
  ],
  [
    'online_platform',
    'sheet',
    'small shell 84 × 70 × 29 mm, 2 mm, 5052',
    JC2,
    small('A5052'),
    { 1: y(787) },
    { guess: 'flat size from the volume, 4 bends, 8 holes' },
  ],
  [
    'online_platform',
    'sheet',
    'the same in stainless 304, brushed, laser mark, 4 threads',
    JC2,
    small('S304', { finish: 'brush', mark: true, taps: 4 }),
    { 1: y(2467), 2: y(1574.5), 3: y(1311.7) },
    { guess: 'as above' },
  ],
  [
    'online_platform',
    'sheet',
    'guitar plate 288 × 219 × 3.17 mm, 5052, flat',
    JCP,
    guard(),
    { 1: y(1324) },
    { guess: 'cut length 1.7 m and 12 openings from the picture' },
  ],
  [
    'online_platform',
    'sheet',
    'the same, color anodize',
    JCP,
    guard({ finish: 'anodC' }),
    { 1: y(3517), 3: y(2902) },
    { guess: 'as above' },
  ],
  [
    'online_platform',
    'sheet',
    '5052 283 × 80 × 2 mm, 8 bends, 6 holes, powder coat',
    'https://rbaron-net.pages.dev/blog/2026/01/08/Babys-first-sheet-metal-fabrication',
    sheet('A5052', 283, 80, 2, { holes: 6, d: 3.3, bends: 8, finish: 'powder' }),
    { 1: 11.32, 10: 4.29, 100: 3.44 },
    { guess: 'flat size from the picture' },
  ],

  [
    'factory',
    'mill',
    '6061 60 × 40 × 20 mm, ±0.05',
    xp,
    mill('A6061', 60, 40, 20, 65, 4, 2, { tol: '0.05' }),
    { 1: [400, 450], 3: [233, 267], 10: [180, 200] },
    { cur: 'CNY', guess: 'fill 65%' },
  ],
  [
    'factory',
    'mill',
    '6061 50 × 50 × 20 mm, clear anodize',
    'https://ginwatecnc.com/zh/blog/cnc-machining-cost-calculator-guide',
    mill('A6061', 50, 50, 20, 65, 4, 2, { finish: 'anod' }),
    { 50: 164.8 },
    { cur: 'CNY', guess: 'fill 65%' },
  ],
  [
    'factory',
    'mill',
    '6061 shell 150 × 100 × 20 mm, clear anodize',
    wmt,
    mill('A6061', 150, 100, 20, 74, 4, 2, { finish: 'anod' }),
    { 5: [115, 130], 50: [105, 125] },
    { cur: 'CNY', guess: 'fill 74%' },
  ],
  [
    'factory',
    'mill',
    '6061 100 × 40 × 10 mm, ±0.05, black anodize',
    'https://rjcmold.com/how-much-does-cnc-machining-cost/',
    mill('A6061', 100, 40, 10, 80, 4, 2, { finish: 'anodC', tol: '0.05' }),
    { 100: [6.8, 10.2] },
    { guess: 'fill 80%' },
  ],
  [
    'factory',
    'mill',
    'aluminum 100 × 75 × 20 mm, 8 features, ±0.05, anodize',
    'https://www.abismould.com/info/how-much-does-cnc-machining-cost-103316672.html',
    mill('A6061', 100, 75, 20, 65, 8, 2, { finish: 'anod', tol: '0.05' }),
    { 500: 15.6 },
    { guess: 'fill 65%' },
  ],
  [
    'factory',
    'mill',
    '6061 from a block of 152 × 152 × 25 mm',
    'https://yijinsolution.com/news-blog/aluminum-machining-cost/',
    mill('A6061', 147.4, 147.4, 20.4, 65, 4, 2),
    { 50: 47 },
    { guess: 'fill 65%' },
  ],
  [
    'factory',
    'mill',
    'aluminum 50 × 50 × 30 mm',
    qdj,
    mill('A6061', 50, 50, 30, 65, 4, 2),
    { 1: [80, 150], 10: [15, 35], 50: [8, 20], 100: [5, 12] },
    { guess: 'fill 65%' },
  ],
  [
    'factory',
    'mill',
    '6061 bracket 120 × 80 × 25 mm, ±0.05, black anodize',
    NA,
    mill('A6061', 120, 80, 25, 60, 4, 2, { finish: 'anodC', tol: '0.05' }),
    { 1: 38.7, 10: 17.1, 50: 10.7, 100: 8.0, 500: 6.1 },
    { guess: 'fill 60%' },
  ],

  [
    'online_platform',
    'mill',
    'keyboard case, top, 170.6 × 104 × 11 mm, 6061, blasted, black anodize, ±0.05',
    OI,
    mill('A6061', 170.6, 104, 11, 45, 10, 2, { finish: 'anodC', tol: '0.05' }),
    { 1: 86.31 },
    { guess: 'fill 45%' },
  ],
  [
    'online_platform',
    'mill',
    'keyboard case, bottom, 166.5 × 100 × 2 mm, the same finish',
    OI,
    mill('A6061', 166.5, 100, 2, 90, 8, 2, { finish: 'anodC', tol: '0.05' }),
    { 1: 14.85 },
    { guess: 'fill 90%' },
  ],
  [
    'online_platform',
    'mill',
    'guitar plate 288 × 219 × 3.17 mm, brass, mirror polish',
    JCP,
    mill('BRASS', 287.9, 218.6, 3.17, 50, 11, 2),
    { 1: y(16001) },
    { guess: 'the polish is not priced here' },
  ],
  [
    'online_platform',
    'mill',
    'the same in polycarbonate and phenolic board',
    JCP,
    mill('PC', 287.9, 218.6, 3.17, 50, 11, 2),
    { 1: [y(4511), y(5643)] },
  ],
  [
    'online_platform',
    'mill',
    'round jig 24 × 24 × 6.6 mm, 6061, blasted and anodized',
    HG,
    disc({ finish: 'anod' }),
    { 6: 16.27, 10: 10.99 },
    { guess: 'the price for 6 is after the review' },
  ],
  ['online_platform', 'mill', 'the same at two other platforms, no finish', HG, disc(), { 10: [21.6, 22.86] }],
  [
    'online_platform',
    'mill',
    'flange 84 × 84 × 36 mm, 6061, ±0.05, 77 cm³',
    DAL,
    mill('A6061', 84, 84, 36, 30.3, 6, 2, { tol: '0.05' }),
    { 1: 72.37, 2: 61.63, 5: 56.42, 10: 47.56, 20: 39.33 },
    { fit: true, guess: '6 holes, 2 clampings' },
  ],
  [
    'factory',
    'turn',
    'stainless 304 turned part 25 mm × 40 mm, 1 hole',
    'https://www.komacut.com/blog/how-much-does-cnc-machining-cost/',
    turn('S304', 25, 40, 70),
    { 10: 7.54, 100: 4.53 },
    { guess: 'length 40 mm and fill 70%' },
  ],
  [
    'factory',
    'turn',
    'the same in 6061',
    'https://www.komacut.com/blog/how-much-does-cnc-machining-cost/',
    turn('A6061', 25, 40, 70),
    { 10: 5.99, 100: 3.25 },
    { guess: 'as above' },
  ],
  [
    'online_platform',
    'turn',
    'stainless 304 shaft 3 mm × 42.7 mm with a flat',
    'https://github.com/NathanHowell/minimeater/blob/master/docs/ordering.md',
    turn('S304', 3, 42.7, 95),
    { 1: 30.8 },
  ],

  [
    'online_platform',
    'print',
    'keyboard case, resin 9600, 106 and 55 cm³',
    QZ,
    print('SLA', 241.6, 94, 17.9, 105.74),
    { 1: 8.82 },
    { guess: 'volume from another page about the same design' },
  ],
  [
    'online_platform',
    'print',
    'sample plate 79 × 36 × 2 mm, nylon SLS, 3 kinds',
    T23,
    thin('SLS', 4.15),
    { 1: [1.03, 1.31] },
    { guess: '4.15 cm³, from the price of the same plate in resin 9600' },
  ],
  ['online_platform', 'print', 'the same in resin LEDO 6060', T23, thin('SLA', 4.15), { 1: 0.57 }, { guess: 'as above' }],
  [
    'online_platform',
    'print',
    'the same in stainless 316L, SLM and binder jet',
    T23,
    thin('SLM', 4.15),
    { 1: [6.33, 8.0] },
    { guess: 'as above' },
  ],
  [
    'online_platform',
    'print',
    'the same in titanium, price after the cut of July 2026',
    T23,
    thin('TC4P', 4.15),
    { 1: 16.96 * 0.53 },
    { guess: 'as above' },
  ],
  [
    'online_platform',
    'print',
    'bracket 40 × 25 × 30 mm, PLA, 8.4 cm³',
    G3,
    print('PLA', 40, 30, 25, 8.4),
    { 1: 4.17 - 3.2 },
    { guess: 'less 3.20 USD freight, the page gives 3.12 to 3.30' },
  ],
  [
    'online_platform',
    'print',
    'box 100 × 70 × 35 mm, PLA, 44.6 cm³',
    G3,
    print('PLA', 100, 70, 35, 44.6),
    { 1: 8.34 - 3.2 },
    { guess: 'as above' },
  ],
  [
    'online_platform',
    'print',
    'sample block 79 × 36 × 10 mm, ABS',
    T23,
    thick('ABSP', 20.8),
    { 1: 5.25 * 0.91 },
    { guess: '20.8 cm³, the same share as the thin plate; after the cut of July 2026' },
  ],
  [
    'online_platform',
    'print',
    'cable tray 250 × 40 × 20 mm, PLA, 51.1 cm³',
    G3,
    print('PLA', 250, 40, 20, 51.1),
    { 1: 10.31 - 3.2 },
    { guess: 'as above' },
  ],
  ['online_platform', 'print', 'sample block, ASA', T23, thick('ASA', 20.8), { 1: 5.9 }, { guess: 'as above' }],
  ['online_platform', 'print', 'sample block, TPU', T23, thick('TPU', 20.8), { 1: 3.0 }, { guess: 'as above' }],
  [
    'online_platform',
    'print',
    'painted plate 30 × 50 × 3 mm, resin',
    'https://yatte-miyo.com/jlc3dp_colorsample/',
    print('SLA', 50, 30, 3, 4.5, { finish: 'paint' }),
    { 1: 2.1 },
  ],
  [
    'online_platform',
    'print',
    'sample plate, resin 9600, painted',
    T23,
    thin('SLA', 4.15, { finish: 'paint' }),
    { 1: 1.92 },
    { guess: '4.15 cm³' },
  ],
  [
    'factory',
    'print',
    'resin 60 × 40 × 30 mm',
    FI + '3d-printing/resin',
    print('SLA', 60, 40, 30, 18),
    { 1: 45, 20: 22 },
    { guess: 'a quarter of the block is solid' },
  ],
  [
    'factory',
    'print',
    'stainless 17-4 PH, 200 g, heat treated',
    'https://www.fabnow3d.com/blog/17-4-ph-stainless-steel-3d-printing/',
    print('SLM', 60, 50, 40, 25.1),
    { 1: 140, 10: 104 },
    { guess: 'counted as 316L' },
  ],
  ['factory', 'print', 'spacer 70 × 35 × 16 mm, PLA, 24 g', FN, gram('PLA', 70, 35, 16, 24, 1.24), { 20: 5.28 }, { fit: true }],
  ['factory', 'print', 'bezel 75 × 45 × 18 mm, resin, 35 g', FN, gram('SLA', 75, 45, 18, 35, 1.15), { 20: 4.2 }, { fit: true }],
  ['factory', 'print', 'clip 65 × 35 × 18 mm, nylon SLS, 22 g', FN, gram('SLS', 65, 35, 18, 22, 1), { 20: 4.18 }, { fit: true }],
  ['factory', 'print', 'the same clip, nylon MJF', FN, gram('MJF', 65, 35, 18, 22, 1.01), { 20: 8.58 }, { fit: true }],
  ['factory', 'print', 'housing 105 × 70 × 30 mm, nylon MJF, 58 g', FN, gram('MJF', 105, 70, 30, 58, 1.01), { 20: 22.62 }, { fit: true }],
  [
    'factory',
    'print',
    'bracket 45 × 30 × 18 mm, stainless 316L, 42 g',
    FN,
    gram('SLM', 45, 30, 18, 42, 7.98),
    { 20: 11.76 },
    { fit: true },
  ],
  [
    'online_platform',
    'laser',
    'clear acrylic 100 × 100 × 2 mm',
    'https://www.elecrow.com/5pcs-acrylic-laser-cutting-service.html',
    acrylic(100, 100, 2),
    { 5: 0.98 },
  ],

  [
    'factory',
    'vcast',
    'ABS-like 100 × 60 × 40 mm',
    FI + 'vacuum-casting/low-volume',
    cast('PU', 100, 60, 40, 48),
    { 10: [60, 70], 20: [45, 55], 100: [25, 45] },
    { guess: 'a fifth of the block is solid. Three pages of the site give three prices' },
  ],
  [
    'factory',
    'vcast',
    'housing 150 × 50 × 20 mm, 50 g',
    'https://www.jcproto.com/new/vacuum-casting-cost-calculator.html',
    cast('PU', 150, 50, 20, 44.6),
    { 20: 62.5 },
  ],
  [
    'factory',
    'vcast',
    'ABS-like, 30 castings, master 500, mold 800, part 30 CNY',
    'https://zhongzhirp.com/list_79/608.html',
    cast('PU', 80, 50, 30, 24),
    { 30: 2200 / 30 },
    { cur: 'CNY', guess: 'the page gives no size: 80 × 50 × 30 mm' },
  ],
  [
    'online_platform',
    'vcast',
    'cube of 50 mm',
    'https://www.jlc.com/portal/server_guide_43569.html',
    cast('PU', 50, 50, 50, 60),
    { 1: 186, 20: 47.9, 100: 42.53 },
    { cur: 'CNY', guess: 'half of the cube is solid' },
  ],
  [
    'any',
    'mold',
    'ABS housing 150 × 100 × 50 mm, 50 g, steel tool',
    'https://www.jlc-3dp.cn/technicalColumnsDetails/57661.html',
    mold('ABS', 150, 100, 50, 47.6),
    { 100: 160, 500: 40 },
    { cur: 'CNY' },
  ],
];
const count = {};
export const PUBLISHED = PARTS.flatMap(([seller, process, part, source, build, prices, x = {}]) => {
  const k = seller + process,
    n = (count[k] = (count[k] || 0) + 1),
    all = PARTS.filter((p) => p[0] + p[1] === k).length,
    used = !!x.fit || all < 3 || n % 3 !== 0;
  return Object.entries(prices).map(([q, v]) => {
    const [lo, hi] = Array.isArray(v) ? v : [v, v],
      f = x.cur === 'CNY' ? 1 : FX;
    return {
      id: `${seller === 'online_platform' ? 'on' : seller === 'factory' ? 'fa' : 'all'}-${process}-${n}-${q}`,
      seller,
      process,
      group: k + n,
      part,
      pieces: +q,
      low: lo * f,
      high: hi * f,
      mid: Math.sqrt(lo * hi) * f,
      source,
      used,
      guess: x.guess || null,
      build,
    };
  });
});
// Worked examples of a Chinese website for Chinese buyers are compared with the domestic price.
export const ready = (o) => {
  const p = o.build();
  p.seller = o.seller === 'any' ? 'factory' : o.seller;
  p.home = /banjinquan/.test(o.source || '');
  return p;
};
// The largest published quantity on an online platform for a process, or for a finish. Printing is sold by weight, so its quantity does not matter.
export const reach = (process, finish) =>
  Math.max(
    0,
    ...PUBLISHED.filter((o) => o.seller === 'online_platform' && (finish ? ready(o).finish === finish : o.process === process)).map(
      (o) => o.pieces,
    ),
  );
export const middle = (a) => {
  const s = [...a].sort((p, q) => p - q),
    n = s.length;
  return n ? (s[Math.floor((n - 1) / 2)] + s[Math.ceil((n - 1) / 2)]) / 2 : null;
};
export const typical = (q) => +Math.exp(middle(q.map((v) => Math.abs(Math.log(v))))).toFixed(2); // the typical error as a factor, up or down
const sum = (rows) => {
  const q = rows.map((r) => r.ratio);
  return {
    n: rows.length,
    parts: new Set(rows.map((r) => r.group)).size,
    websites: new Set(rows.map((r) => (r.source ? new URL(r.source).host : 'not recorded'))).size,
    typical_error: q.length ? typical(q) : null,
    median_ratio: q.length ? +middle(q).toFixed(2) : null,
    lowest_ratio: q.length ? Math.min(...q) : null,
    highest_ratio: q.length ? Math.max(...q) : null,
    inside_range: rows.filter((r) => r.inside).length,
  };
};
export function calibrate(rate = valueOf, bounds = (id) => [RATES[id][3], RATES[id][5]]) {
  const ids = Object.keys(RATES).filter((id) => id !== 'kf'),
    rows = PUBLISHED.map(({ build, ...o }) => {
      const p = ready({ build, ...o }),
        n = o.pieces,
        w = withRange((r) => partCost(p, n, r), rate, ids, bounds),
        f = (v) => +(v / FX).toFixed(2);
      return {
        ...o,
        low: f(o.low),
        high: f(o.high),
        mid: f(o.mid),
        model: f(w.mid.total / n),
        model_low: f(w.lo / n),
        model_high: f(w.hi / n),
        ratio: +(w.mid.total / n / o.mid).toFixed(3),
        inside: w.lo / n <= o.high && o.low <= w.hi / n,
      };
    });
  const by = {};
  for (const r of rows) (by[`${r.process}.${r.seller}`] ||= []).push(r);
  for (const [k, l] of Object.entries(by))
    by[k] = {
      ...sum(l),
      unseen_same_websites: l
        .filter((r) => !r.used)
        .every((r) =>
          l.some(
            (q) =>
              (q.used && q.source === r.source) || (q.used && q.source && r.source && new URL(q.source).host === new URL(r.source).host),
          ),
        ),
      used: sum(l.filter((r) => r.used)),
      unseen: sum(l.filter((r) => !r.used)),
      few: sum(l.filter((r) => r.pieces <= 5)),
      more: sum(l.filter((r) => r.pieces > 5)),
    };
  // What the compared parts were like: their finishes and the longest side.
  for (const o of PUBLISHED) {
    const k = by[`${o.process}.${o.seller}`],
      p = ready(o),
      side = Math.max(...partBox(p).size);
    (k.finishes ||= new Set()).add(p.finish);
    k.longest_mm = Math.max(k.longest_mm || 0, side);
  }
  return { rows, by };
}
let kept;
export const calibration = () => (kept ||= calibrate());
