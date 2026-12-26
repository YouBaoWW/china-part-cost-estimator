// How a program uses the pages, and the plain text that stands first in each file. Used by the pages and by the build.
export const HOW = {
  run: 'await ruanTools.run(name, request) gives the same result as "node ruan.mjs <name> request.json". Add "page": "en" or "zh" to the request for one plain page in the field page.',
  describe:
    'ruanTools.describe() lists the functions. ruanTools.describe(name) gives the request schema, the result schema and an example.',
  files:
    'ruanTools.add_file(name, content) makes a STEP or DXF file known, content as text, Uint8Array, ArrayBuffer or {base64}. Then name it in parts[].file. STEP files are read by the page part-cost-estimate.html and by the command line.',
  current:
    'await ruanTools.current() gives the request and the result of what is on the screen. The same stands as JSON in script#result, with is_example: true while the page shows its own example.',
  text: 'await ruanTools.text_for_ai() gives the text of the button "Copy for AI", at most 6,000 characters.',
  project:
    'ruanTools.project() gives the project record of this page. await ruanTools.open_project(object) opens one. Old decision map files are read too.',
};
export const ABOUT = {
  cost: {
    fn: 'estimate_cost',
    en: [
      'Part cost estimate',
      'This page estimates the factory price and the delivered cost of custom parts made in China, for 1 to 1,000 products: sheet metal, CNC milling and turning, 3D printing, vacuum casting, injection molding, laser cutting. It reads STEP and DXF files or typed dimensions. It gives the price for one product and for the whole order, a range, each cost line with its formula, and freight and duty to the United States, Germany, France, the Netherlands and the United Kingdom. It is an estimate from published prices and labeled guesses, not a quotation. No factory has confirmed the numbers.',
    ],
    zh: [
      '零件成本估算',
      '估算在中国定做零件的出厂价和到手成本，1 到 1,000 套：钣金、CNC、3D 打印、真空复模、注塑、激光切割。可以读 STEP 和 DXF 文件，也可以手填尺寸。按公开价格和标明的猜测估算，不是报价，没有工厂确认过。',
    ],
  },
  plan: {
    fn: 'plan_schedule',
    en: [
      'Delivery date planner',
      'This page calculates when custom products made in China arrive, or the latest day to start for a needed date. It counts prototype rounds, parts, finish, circuit boards, assembly, tests, packaging, freight, customs, Chinese holidays and the holidays of the destination. It gives the steps that decide the date, a version with reserve time, and changes that would meet the date. The durations are estimates from published sources and labeled guesses. No factory has promised them.',
    ],
    zh: [
      '上市日期倒推',
      '算在中国定做的产品哪天能到，或者要在某天收到货，最晚哪天开始。算进了打样、零件、表面处理、电路板、组装、测试、包装、运输、清关和两边的假期。工期来自公开资料和标明的猜测，没有工厂承诺过。',
    ],
  },
  map: {
    fn: null,
    en: [
      'Decision map',
      'This page holds the questions that a custom product has to settle, the answer to each one, its state (settled, said, on hold, open), where it is recorded, and who said what for and against it, in exact words. The questions are the field "decisions" of project.json, the project record that the three pages share. The page never marks an answer as settled by itself.',
    ],
    zh: [
      '对话图谱',
      '记录一个定制产品要定下来的问题：每个问题现在的答案、状态（已定、说过没定、先放着、未定）、记在哪里，还有谁说过什么，原话不改。这些问题就是 project.json 里的 decisions，三个网页共用这个项目文件。网页不会自己把答案标成已定。',
    ],
  },
};
const USE = {
  en: 'Everything runs inside this file. Nothing is sent anywhere. For programs: open the file in a browser and call window.ruanTools.run(name, request), or run "node ruan.mjs" next to this file. The functions are listed in script#tool-manifest, the current result is in script#result.',
  zh: '全部在这个文件里运行，不会把任何内容发出去。程序可以调用 window.ruanTools.run(name, request)，或运行旁边的 node ruan.mjs。函数清单在 script#tool-manifest，当前结果在 script#result。',
};
// One worked example in the plain text of each file, calculated by the build, so that a reader without a browser sees real figures.
export const SAMPLE = {
  cost: {
    request: {
      parts: [
        {
          process: 'sheet_metal',
          material: 'AL_5052',
          length_mm: 180,
          width_mm: 120,
          thickness_mm: 1.5,
          bends: 2,
          holes: 4,
          finish: 'powder_coat',
        },
      ],
      quantities: [50],
      destination: 'US',
      freight: 'air_freight',
    },
    en: 'an aluminum bracket, flat size 180 x 120 x 1.5 mm before bending, 2 bends, 4 holes, powder coated, 50 pieces, by air freight to the United States',
    zh: '铝板支架，折弯前的展开尺寸 180 × 120 × 1.5 毫米，2 道折弯，4 个孔，喷粉，50 件，空运到美国',
  },
  plan: {
    request: {
      start_date: '2027-01-04',
      needed_by: '2027-06-30',
      quantity: 50,
      prototype_rounds: 1,
      product: { sheet_metal: true, surface_finish: true },
      destination: 'US_EAST',
      freight_mode: 'air_freight',
    },
    en: '50 powder coated sheet metal products, one round of prototypes, start on January 4, 2027, needed in the eastern United States by June 30, 2027, by air freight',
    zh: '50 套喷粉钣金产品，打样一轮，2027 年 1 月 4 日开始，2027 年 6 月 30 日前要空运到美国东部',
  },
};
export const aboutText = (k) => [ABOUT[k].en[0], ABOUT[k].en[1], USE.en, ABOUT[k].zh[0], ABOUT[k].zh[1], USE.zh];
