// Real projects with published dates, compared with this planner. Dates come from the makers' own logs.
import { DUR } from './plan-data.mjs';
import { plan, day } from './plan-model.mjs';
import { N } from './text.mjs';

const H = 'https://signatura.limited/pages/hope-timeline',
  J = 'https://jjwconcepts.com/pages/project-timelines';
// source_of_durations: the planner's cosmetic, soft case and courier times were read from this same log, so agreement proves nothing.
export const PROJECTS = [
  {
    id: 'boards_112',
    what: N('112 circuit boards, parts not all in stock', '112 块电路板，元件不全现货'),
    start: '2026-04-17',
    end: '2026-05-25',
    input: { stage: 3, qty: 112, pcb: true, longParts: true },
    until: 'pcba',
    url: H,
    in_sample: false,
  },
  {
    id: 'lamp_500',
    what: N(
      '500 lamps with mold, metal parts and boards, from drawings to the first units. Published by month',
      '500 盏灯，有模具、金属件、电路板，从图纸到第一批成品。只公布到月份',
    ),
    start: '2025-03-01',
    end: '2025-10-15',
    input: {
      stage: 1,
      rounds: 2,
      qty: 500,
      cnc: true,
      mold: true,
      pcb: true,
      finish: true,
      pack: true,
      assy: true,
      cert: true,
      shop: false,
    },
    until: 'assy',
    url: 'https://www.simonberens.com/p/lessons-learned-shipping-500-units',
    in_sample: false,
  },
  {
    id: 'cosmetic_55',
    what: N('55 CNC enclosures, cosmetic anodize', '55 个 CNC 外壳，外观阳极'),
    start: '2026-03-24',
    end: '2026-12-08',
    input: { stage: 3, qty: 55, cnc: true, finish: true, cosmetic: true },
    until: 'make',
    url: H,
    in_sample: true,
  },
  {
    id: 'cosmetic_keyboard',
    what: N('Keyboard, cosmetic, quantity not published', '键盘，外观件，数量没公布'),
    start: '2023-05-01',
    end: '2023-09-30',
    input: { stage: 3, qty: 100, cnc: true, finish: true, cosmetic: true },
    until: 'make',
    url: J,
    in_sample: true,
  },
  {
    id: 'cosmetic_tray_1',
    what: N('Desk tray, cosmetic, quantity not published', '桌面托盘，外观件，数量没公布'),
    start: '2022-07-07',
    end: '2022-11-17',
    input: { stage: 3, qty: 100, cnc: true, finish: true, cosmetic: true },
    until: 'make',
    url: J,
    in_sample: true,
  },
  {
    id: 'cosmetic_tray_2',
    what: N('Desk tray, finished twice', '桌面托盘，表面做了两次'),
    start: '2024-07-07',
    end: '2025-01-03',
    input: { stage: 3, qty: 100, cnc: true, finish: true, cosmetic: true },
    until: 'make',
    url: J,
    in_sample: true,
  },
];
// The days up to the step `until`. The order logs start at the payment, so those runs hold no bank transfer. Chinese holidays before 2026 are not stored.
export function calibratePlan(level = 1) {
  const get = (id, l) => DUR[id][3 + l],
    days = (p, input) => {
      const s = { rounds: 0, dest: 'USW', mode: 'air', shop: true, ...input, start: p.start, need: '2029-01-01' },
        a = plan(s, (id, l) => (l === 1 ? get(id, level) : get(id, l)), false);
      return a.by[p.until]
        ? Math.max(...a.tasks.filter((t) => t.id === p.until || (t.id === 'finishB' && !input.cosmetic)).map((t) => t.ef)) - day(p.start)
        : null;
    };
  return PROJECTS.map((p) => {
    const real = day(p.end) - day(p.start),
      planned = days(p, p.input),
      plain = p.input.cosmetic ? days(p, { ...p.input, cosmetic: false }) : planned;
    return {
      id: p.id,
      what: p.what,
      real_days: real,
      planned_days: planned,
      planned_days_without_cosmetic_route: plain,
      difference: planned - real,
      in_sample: p.in_sample,
      url: p.url,
      start: p.start,
      end: p.end,
    };
  });
}
let kept;
export const planCalibration = () => (kept ||= calibratePlan());
export function planAccuracy(st) {
  const c = planCalibration(),
    b = c.find((x) => x.id === 'boards_112'),
    lamp = c.find((x) => x.id === 'lamp_500'),
    cos = c.filter((x) => x.id.startsWith('cosmetic')),
    en = [],
    zh = [],
    lo = Math.min(...cos.map((x) => x.real_days)),
    hi = Math.max(...cos.map((x) => x.real_days)),
    pl = Math.round(cos.reduce((s, x) => s + x.planned_days_without_cosmetic_route, 0) / cos.length);
  if (st.pcb) {
    en.push(`One real order of 112 circuit boards took ${b.real_days} days, and this planner gives ${b.planned_days}.`);
    zh.push(`一个真实的 112 块电路板订单用了 ${b.real_days} 天，这个计划器算 ${b.planned_days} 天。`);
  }
  if (st.sheet || st.cnc) {
    en.push(`Four real batches of cosmetic metal parts took ${lo} to ${hi} days, where normal times give about ${pl}.`);
    zh.push(`四批真实的外观金属件用了 ${lo} 到 ${hi} 天，按普通工期只算 ${pl} 天左右。`);
  }
  if (st.mold) {
    en.push(
      `A real project of 500 lamps took about ${lamp.real_days} days from drawings to the first units, and this planner gives ${lamp.planned_days}.`,
    );
    zh.push(`一个真实的 500 盏灯项目，从图纸到第一批成品约 ${lamp.real_days} 天，这个计划器算 ${lamp.planned_days} 天。`);
  }
  en.push('No order made with this plan has been followed yet.');
  zh.push('还没有一个真实订单是照这份计划跟到底的。');
  return { text: N(en.join(' '), zh.join('')), real_projects: c.length };
}
