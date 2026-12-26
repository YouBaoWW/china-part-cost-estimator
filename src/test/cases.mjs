// The worked cases of the specification as project records. They are invented examples, not real orders.
import { snapshot, linesDigest } from '../project.mjs';
const V = (v, unit, src, quote, o = {}) => ({
  v,
  unit,
  status: 'settled',
  basis: 'stated',
  src: [src],
  quote,
  by: 'BUYER',
  date: '2026-12-20',
  ...o,
});
export function release(P, rev, src) {
  const lines = snapshot(P.lines.filter((x) => x.removed_in_rev == null));
  P.project.current_rev = rev;
  P.project.releases.push({ rev, date: '2026-12-21', sha256: linesDigest(lines), released_by: 'BUYER', src, lines });
  return P;
}
const SPEC =
  'Specification for the sensor enclosure. Housing for an outdoor air sensor. We need 50 enclosures. Sheet thickness 1.5 mm, 5052-H32 aluminum. Powder coat RAL 9005 matt. No coat within 12 mm diameter around the ground screw. Sensor hole spacing 40.00 mm, plus or minus 0.10 mm after coating. Fit test with a real sensor on every unit. DAP Rotterdam, Netherlands. Finished within 15 working days. The factory delivers assembled and tested enclosures. M4 screw, length 8 mm. Color matt black as stated.';
export function enclosure() {
  const P = {
    schema: 'project/1',
    schema_version: '1.0',
    project: {
      id: 'sensor-enclosure',
      title_en: 'Sensor enclosure',
      title_zh: '传感器外壳',
      created: '2026-12-20',
      updated: '2026-12-21',
      report_currency: 'USD',
      current_rev: 0,
      releases: [],
    },
    sources: [
      { id: 'S1', kind: 'buyer_message', party: 'BUYER', channel: 'email', received: '2026-12-20', lang: 'en', text: SPEC },
      {
        id: 'S2',
        kind: 'buyer_message',
        party: 'BUYER',
        channel: 'email',
        received: '2026-12-20',
        lang: 'en',
        text: 'I confirm this specification as revision 1.',
      },
      {
        id: 'S3',
        kind: 'buyer_message',
        party: 'BUYER',
        channel: 'email',
        received: '2026-12-21',
        lang: 'en',
        text: 'I confirm this specification as revision 2.',
      },
    ],
    parties: [
      { id: 'BUYER', role: 'buyer', name: 'Example buyer' },
      { id: 'FACTORY', role: 'supplier', name: 'Example factory', legal_name_zh: '示例五金有限公司', makes: ['P1'] },
    ],
    files: [
      { id: 'F1', name: 'enclosure.step', rev: 'B', role: 'geometry', part: 'P1' },
      { id: 'F2', name: 'enclosure-drawing.pdf', rev: 'B', role: 'drawing', part: 'P1' },
    ],
    parts: [
      {
        id: 'P1',
        name_en: 'Housing',
        name_zh: '外壳',
        kind: 'make',
        process: 'sheet',
        per_set: 1,
        files: ['F1', 'F2'],
        cost: { file: null, length_mm: 300, width_mm: 240, bends: 4, holes: 6 },
      },
      { id: 'P2', name_en: 'Sensor', name_zh: '传感器', kind: 'buyer_supplied', per_set: 1 },
      { id: 'P3', name_en: 'Cover screw', name_zh: '盖板螺丝', kind: 'buy', process: 'fastener', per_set: 4 },
    ],
    lines: [
      {
        id: 'L1',
        field: 'quantity_batch',
        value: V(50, 'products', 'S1', 'We need 50 enclosures'),
        critical: true,
        check: { type: 'attribute', method: 'count' },
      },
      {
        id: 'L2',
        part: 'P1',
        field: 'thickness',
        value: V(1.5, 'mm', 'S1', 'Sheet thickness 1.5 mm', { low: 1.4, high: 1.6 }),
        critical: true,
        check: { type: 'variable', method: 'micrometer', tool: 'micrometer', uncertainty_k2: 0.01 },
      },
      {
        id: 'L3',
        part: 'P1',
        field: 'material',
        value: V('5052-H32', null, 'S1', '5052-H32 aluminum'),
        critical: true,
        check: { type: 'attribute', method: 'mill certificate' },
      },
      {
        id: 'L4',
        part: 'P1',
        field: 'finish',
        value: V('Powder coat RAL 9005 matt', null, 'S1', 'Powder coat RAL 9005 matt', { v_zh: '喷粉 RAL 9005 哑光' }),
        check: { type: 'attribute', method: 'color card' },
      },
      {
        id: 'L5',
        part: 'P1',
        field: 'masked_area',
        value: V(
          'No coat within 12 mm diameter around the ground screw',
          null,
          'S1',
          'No coat within 12 mm diameter around the ground screw',
          { v_zh: '接地螺丝周围直径 12 mm 内不喷粉' },
        ),
        critical: true,
        check: { type: 'attribute', method: 'ruler and continuity test' },
      },
      {
        id: 'L6',
        part: 'P1',
        field: 'critical_dimension',
        label_en: 'Sensor hole spacing',
        label_zh: '传感器孔距',
        value: V(40, 'mm', 'S1', 'Sensor hole spacing 40.00 mm, plus or minus 0.10 mm after coating', { low: 39.9, high: 40.1 }),
        critical: true,
        applies: 'after_finish',
        check: { type: 'variable', method: 'caliper', tool: 'caliper', uncertainty_k2: 0.03 },
      },
      {
        id: 'L7',
        field: 'fit_test',
        value: V('Fit test with a real sensor on every unit', null, 'S1', 'Fit test with a real sensor on every unit', {
          v_zh: '每套都用真实传感器试装',
        }),
        critical: true,
        check: { type: 'attribute', method: 'fit test', count: 'all' },
      },
      { id: 'L8', field: 'trade_term', value: V('DAP Rotterdam', null, 'S1', 'DAP Rotterdam') },
      { id: 'L9', field: 'lead_time', value: V(15, 'working_days', 'S1', 'Finished within 15 working days') },
      {
        id: 'L10',
        field: 'purpose',
        value: V('Housing for an outdoor air sensor', null, 'S1', 'Housing for an outdoor air sensor', { v_zh: '室外空气传感器的外壳' }),
      },
      { id: 'L11', field: 'delivery_country', value: V('Netherlands', null, 'S1', 'Netherlands', { v_zh: '荷兰' }) },
      {
        id: 'L12',
        field: 'scope',
        value: V('Assembled and tested enclosures', null, 'S1', 'assembled and tested enclosures', { v_zh: '装好并测试过的外壳' }),
      },
      {
        id: 'L13',
        part: 'P3',
        field: 'screw_length',
        value: V(8, 'mm', 'S1', 'M4 screw, length 8 mm'),
        depends_on: ['L2'],
        fit: { kind: 'screw', screw: 'L13', stack: ['L2'], engagement_min: 4 },
      },
      {
        id: 'L14',
        part: 'P1',
        field: 'color',
        value: V('RAL 9005 matt', null, 'S1', 'RAL 9005 matt', { v_zh: 'RAL 9005 哑光' }),
        check: { type: 'attribute', method: 'color card' },
      },
    ],
    decisions: [
      {
        id: 'D1',
        question: 'Which parts of the housing stay free of coat?',
        answer: 'Masked around the ground screw',
        status: 'settled',
        line_ids: ['L5'],
      },
    ],
    requests: [],
    replies: [],
    quotes: [],
    inspections: [],
    changes: [],
    schedule: { start_date: '2027-01-04', tasks: [] },
    handovers: [],
    events: [],
  };
  release(P, 1, 'S2');
  return release(P, 2, 'S3');
}
const Sd = (v, unit, quote, o = {}) => ({ v, unit, status: 'said', basis: 'stated', src: ['S1'], quote, by: 'BUYER', ...o });
const LAMP_TEXT =
  'I want to make about 30 desk lamps. Aluminum base, 3D printed shade, warm light, USB-C power. I need them before a design fair in May. Budget around $100 each.';
export function lamp() {
  return {
    schema: 'project/1',
    schema_version: '1.0',
    project: { id: 'desk-lamp', title_en: 'Desk lamp', title_zh: '台灯', current_rev: 0, releases: [] },
    sources: [{ id: 'S1', kind: 'buyer_message', party: 'BUYER', received: '2026-12-22', lang: 'en', text: LAMP_TEXT }],
    parties: [{ id: 'BUYER', role: 'buyer', name: 'Example buyer' }],
    parts: [
      { id: 'P1', name_en: 'Base', name_zh: '底座', kind: 'make', process: null, per_set: 1 },
      { id: 'P2', name_en: 'Shade', name_zh: '灯罩', kind: 'make', process: 'print', per_set: 1 },
      { id: 'P3', name_en: 'Light source and power', name_zh: '光源和供电', kind: 'buy', process: 'other', per_set: 1 },
    ],
    lines: [
      { id: 'L1', field: 'quantity_batch', value: Sd(30, 'products', 'about 30 desk lamps', { note: 'approximate' }) },
      { id: 'L2', part: 'P1', field: 'material', value: Sd('Aluminum', null, 'Aluminum base', { v_zh: '铝' }) },
      { id: 'L3', part: 'P2', field: 'process', value: Sd('3D printing', null, '3D printed shade', { v_zh: '3D 打印' }) },
      { id: 'L4', part: 'P3', field: 'light', value: Sd('warm', null, 'warm light', { v_zh: '暖光' }) },
      { id: 'L5', part: 'P3', field: 'connector_type', value: Sd('USB-C', null, 'USB-C power') },
      { id: 'L6', field: 'budget', value: Sd(100, null, 'Budget around $100 each', { private: true }) },
      { id: 'L7', field: 'needed_by', value: { v: null, status: 'open', note: 'before a design fair in May, day not known' } },
      { id: 'L8', field: 'purpose', value: Sd('Desk lamp', null, 'desk lamps', { v_zh: '台灯' }) },
      { id: 'L9', part: 'P1', field: 'material', label_en: 'Grade', label_zh: '牌号', value: { v: null, status: 'open' } },
      { id: 'L10', field: 'delivery_country', value: { v: null, status: 'open' } },
    ],
  };
}

export function bracket() {
  const T =
      'We need 50 sets. One set is 2 left and 2 right brackets, 6061-T6, clear anodize, two M5 threads each. Size 80 x 50 x 20 mm. Hole spacing 40.00 mm, plus or minus 0.10 mm after anodizing. General tolerance ISO 2768-mK. The brackets hold a display on a wall. Parts only, no assembly. Ship to the United States, FCA Shenzhen, by courier. We need them by 2027-07-15.',
    s = (id, field, v, unit, quote, o = {}) => {
      const { part, value, ...rest } = o;
      return { id, ...(part ? { part } : {}), field, value: V(v, unit, 'S1', quote, value), ...rest };
    };
  const P = {
    schema: 'project/1',
    schema_version: '1.0',
    project: {
      id: 'bracket-set',
      title_en: 'Bracket set',
      title_zh: '支架套装',
      created: '2026-12-20',
      report_currency: 'USD',
      current_rev: 0,
      releases: [],
    },
    sources: [
      { id: 'S1', kind: 'buyer_message', party: 'BUYER', received: '2026-12-20', lang: 'en', text: T },
      {
        id: 'S2',
        kind: 'buyer_message',
        party: 'BUYER',
        received: '2026-12-21',
        lang: 'en',
        text: 'I confirm this specification as revision 1.',
      },
    ],
    parties: [
      { id: 'BUYER', role: 'buyer', name: 'Example buyer' },
      { id: 'FACTORY', role: 'supplier', name: 'Example machine shop', legal_name_zh: '示例精密机械有限公司' },
    ],
    files: [
      { id: 'F1', name: 'bracket-left.step', rev: 'A', role: 'geometry', part: 'P1' },
      { id: 'F2', name: 'bracket-right.step', rev: 'A', role: 'geometry', part: 'P2' },
    ],
    parts: ['P1', 'P2'].map((id, i) => ({
      id,
      name_en: i ? 'Right bracket' : 'Left bracket',
      name_zh: i ? '右支架' : '左支架',
      kind: 'make',
      process: 'mill',
      per_set: 2,
      files: ['F' + (i + 1)],
      cost: { file: null, volume_percent: 45, holes: 4, tapped_holes: 2, sides_machined: 2 },
    })),
    lines: [
      s('L1', 'quantity_batch', 50, 'sets', 'We need 50 sets', { critical: true, check: { type: 'attribute', method: 'count' } }),
      ...['P1', 'P2'].flatMap((part, i) => {
        const n = (k) => 'L' + (2 + i * 6 + k),
          z = { v_zh: null };
        void z;
        return [
          s(n(0), 'material', '6061-T6', null, '6061-T6', {
            part,
            critical: true,
            check: { type: 'attribute', method: 'mill certificate' },
          }),
          s(n(1), 'finish', 'Clear anodize', null, 'clear anodize', {
            part,
            value: { v_zh: '本色阳极氧化' },
            check: { type: 'attribute', method: 'visual' },
          }),
          s(n(2), 'thread', 'Two M5 threads', null, 'two M5 threads each', {
            part,
            value: { v_zh: '两个 M5 螺纹孔' },
            critical: true,
            check: { type: 'attribute', method: 'thread gauge' },
          }),
          s(n(3), 'overall_size', [80, 50, 20], 'mm', 'Size 80 x 50 x 20 mm', { part }),
          s(n(4), 'critical_dimension', 40, 'mm', 'Hole spacing 40.00 mm, plus or minus 0.10 mm after anodizing', {
            part,
            label_en: 'Hole spacing',
            label_zh: '孔距',
            value: { low: 39.9, high: 40.1 },
            critical: true,
            applies: 'after_finish',
            check: { type: 'variable', method: 'caliper', tool: 'caliper', uncertainty_k2: 0.03 },
          }),
          s(n(5), 'general_tolerance', 'ISO 2768-mK', null, 'General tolerance ISO 2768-mK', { part }),
        ];
      }),
      s('L14', 'purpose', 'Holds a display on a wall', null, 'The brackets hold a display on a wall', {
        value: { v_zh: '把显示屏装在墙上' },
      }),
      s('L15', 'scope', 'Parts only, no assembly', null, 'Parts only, no assembly', { value: { v_zh: '只要零件，不组装' } }),
      s('L16', 'delivery_country', 'United States', null, 'United States', { value: { v_zh: '美国' } }),
      s('L17', 'trade_term', 'FCA Shenzhen', null, 'FCA Shenzhen'),
      s('L18', 'freight_mode', 'courier', null, 'by courier', { value: { v_zh: '快递' } }),
      s('L19', 'needed_by', '2027-07-15', null, 'We need them by 2027-07-15'),
    ],
    decisions: [],
    requests: [],
    replies: [],
    quotes: [],
    inspections: [],
    changes: [],
    schedule: { start_date: '2027-03-01', already_done: 'supplier_chosen', tasks: [] },
    handovers: [],
    events: [],
  };
  return release(P, 1, 'S2');
}
