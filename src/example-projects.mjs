// Three invented projects with every call in order. package.mjs runs them through ruan.mjs and stores requests and results.
import { enclosure, lamp, bracket } from './test/cases.mjs';

const P = 'project.json';
function housing() {
  const p = enclosure(),
    a = p.parts[0];
  delete a.cost;
  p.project.id = 'sensor-enclosure';
  return p;
}
function brackets() {
  const p = bracket();
  p.files = [
    { id: 'F1', name: 'bracket-left.pdf', rev: 'A', role: 'drawing', part: 'P1' },
    { id: 'F2', name: 'bracket-right.pdf', rev: 'A', role: 'drawing', part: 'P2' },
  ];
  for (const x of p.parts) delete x.cost.file;
  return p;
}
export const PROJECTS = [
  {
    dir: 'lamp',
    zh: '台灯',
    about: {
      en: 'A first idea in five sentences. Most facts are missing: the cost estimate names what is missing and gives no price, and the schedule can already be made.',
      zh: '只有五句话的想法。大部分事实都缺：算价只说缺什么，不给价；日期可以先排。',
    },
    record: lamp(),
    files: [],
    steps: [
      [
        'estimate_cost',
        { project: P, destination: 'US', freight: 'courier' },
        {
          fails: {
            zh: '底座没写工艺，灯罩没有尺寸。工具只说缺什么，不给价。',
            en: 'The base has no process and the shade has no size. The tool names the missing facts and gives no price.',
          },
        },
      ],
      [
        'plan_schedule',
        {
          project: P,
          start_date: '2027-01-04',
          needed_by: '2027-05-10',
          prototype_rounds: 1,
          already_done: 'nothing',
          destination: 'US_EAST',
          freight_mode: 'air_freight',
          product: { sheet_metal: true, printed_3d: true, surface_finish: true, assembly: true },
        },
      ],
    ],
  },
  {
    dir: 'enclosure',
    zh: '传感器外壳',
    about: { en: 'A confirmed specification with a STEP file: cost and delivery date.', zh: '规格已确认，带 STEP 文件：算价和排期。' },
    record: housing(),
    files: [['tray-1.5mm.step', 'enclosure.step']],
    steps: [
      ['estimate_cost', { project: P, freight: 'courier' }],
      ['plan_schedule', { project: P, needed_by: '2027-06-30', prototype_rounds: 1, already_done: 'nothing', freight_mode: 'courier' }],
    ],
  },
  {
    dir: 'bracket',
    zh: '支架',
    about: { en: 'Two machined parts given by dimensions, with a delivery date.', zh: '两种铣削件，只给尺寸，没有 3D 文件，有交货日期。' },
    record: brackets(),
    files: [],
    steps: [
      ['estimate_cost', { project: P }],
      ['plan_schedule', { project: P, prototype_rounds: 1 }],
    ],
  },
];
