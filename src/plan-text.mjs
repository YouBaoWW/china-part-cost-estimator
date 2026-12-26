// Step names, single changes and the message to a supplier. Pure functions: the language is always an argument.
import { DESTS, MODES, LANES } from './plan-data.mjs';
import { iso, day } from './plan-model.mjs';
import { num, T, NM, N } from './text.mjs';

const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
export const fmt = (n, l) => {
  if (!Number.isFinite(n)) return '';
  const [y, m, d] = iso(n).split('-').map(Number);
  return l === 'zh' ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : `${MON[m - 1]} ${d}, ${y}`;
};
export const TN = {
  files: ['Drawings and part list', '图纸和物料清单'],
  quotes: ['Supplier search and quotes', '找供应商和比价'],
  dfm: ['Factory review of the design', '工厂审图'],
  contract: ['Contract', '签合同'],
  moldRev: ['Mold changed once more', '模具再改一次'],
  labQ: ['Queue at the laboratory', '实验室排队'],
  certFix: ['Failed test: change and test again', '认证没过，改了再测'],
  vacB: ['Vacuum-cast parts, batch', '真空复模件批量'],
  cableB: ['Cables, batch', '线束批量'],
  silM: ['Silicone mold', '硅胶模'],
  silB: ['Silicone parts, batch', '硅胶件批量'],
  softS: ['Soft case, first piece', '软包首件'],
  softB: ['Soft cases, batch', '软包批量'],
  boards: ['Bare circuit boards', '电路板空板'],
  burn: ['Running test', '老化测试'],
  rework: ['Failed inspection: rework', '验货没过，返工'],
  papers: ['Export papers', '出口资料'],
  hold: ['Customs check', '海关查验'],
  payM: ['Mold payment', '付模具款'],
  payB: ['Batch deposit', '付批量定金'],
  mold: ['Mold, first parts', '开模到首件'],
  moldFix: ['Mold correction and approval', '修模和确认'],
  parts: ['Electronic parts, not in stock', '非现货电子元件'],
  make: ['Metal parts, batch', '金属件批量'],
  finishB: ['Surface finish, batch', '表面处理批量'],
  printB: ['3D printed parts, batch', '3D 打印批量'],
  molded: ['Molded parts, batch', '注塑批量'],
  pcba: ['Circuit board assembly, batch', '电路板贴片批量'],
  packS: ['Packaging prototype', '包装打样'],
  packR: ['Packaging production', '包装生产'],
  assy: ['Assembly and test', '组装和测试'],
  cert: ['Approval tests, US and EU', '美欧认证测试'],
  un383: ['Battery transport test', '电池运输测试'],
  inspect: ['Inspection', '验货'],
  payF: ['Final payment', '付尾款'],
  freight: ['Freight', '运输'],
  customs: ['Customs clearance', '清关'],
  inland: ['Delivery to the door', '送货上门'],
};
// The name of a step from its id alone, for example build2.
export function stepName(t, mode, l) {
  const z = l === 'zh';
  if (t.round) {
    const k = t.id.replace(/\d+$/, ''),
      n = t.rounds > 1 ? ' ' + t.round : '';
    return z
      ? `样品${n}：${{ payP: '付款', build: '制作', sample: '快递', test: '测试和改图' }[k]}`.replace('： ', '：')
      : `Prototype${n}, ${{ payP: 'payment', build: 'build', sample: 'courier', test: 'test and changes' }[k]}`;
  }
  return t.id === 'freight' ? NM(l, MODES[mode]) : TN[t.id][z ? 1 : 0];
}

// Every single change that can be tried on a plan, with its risk. patch goes over the plan input.
export function changes(st) {
  const o = [],
    add = (id, name, patch, risk) => o.push({ id, name, patch, risk }),
    r = st.stage < 3;
  if (r && st.rounds > 1)
    add(
      'r-',
      N('One prototype round fewer', '少打一轮样'),
      { rounds: st.rounds - 1 },
      N('Faults found later cost more.', '后面才发现的问题更贵。'),
    );
  if (r)
    add(
      'r+',
      N('One prototype round more', '多打一轮样'),
      { rounds: Math.min(8, st.rounds + 1) },
      N('Time to keep free if a test fails.', '测试不过时要用到的时间。'),
    );
  for (const m in MODES)
    if (m !== st.mode && LANES[st.dest][m])
      add(
        'm-' + m,
        N(`${MODES[m].en} instead of ${MODES[st.mode].en.toLowerCase()}`, `${MODES[st.mode].zh}改${MODES[m].zh}`),
        { mode: m },
        m === 'courier'
          ? N('Highest price for heavy goods.', '重货最贵。')
          : m === 'sea'
            ? N('Lowest price above about 2 m³.', '约 2 立方米以上最便宜。')
            : N('', ''),
      );
  const early = (k, en, zh, ren, rzh) =>
    add(k, N(en + (st[k] ? ', in use' : ''), zh + (st[k] ? '，已采用' : '')), { [k]: !st[k] }, N(ren, rzh));
  if (st.pcb && st.cert)
    early(
      'batchEarly',
      'Batch started before the test results',
      '没等认证结果就开始批量',
      'A failed test means rework on finished products.',
      '测试不过，做好的成品要返工。',
    );
  if (r && st.pcb && st.longParts)
    early(
      'earlyParts',
      'Electronic parts ordered during the last prototype',
      '最后一轮打样时就订电子元件',
      'Parts can be left over if the design changes.',
      '设计一改，元件可能用不上。',
    );
  if (r && st.pack)
    early(
      'earlyPack',
      'Packaging prototype during the last product prototype',
      '最后一轮打样时就打包装样',
      'The box size can still change.',
      '盒子尺寸可能还会变。',
    );
  if (r && st.pcb && st.cert)
    early(
      'earlyCert',
      'Tests started with the last prototype',
      '用最后一轮样品就开始认证',
      'A design change can need new tests.',
      '设计一改，可能要重测。',
    );
  if (r && st.mold)
    early(
      'earlyMold',
      'Mold started before the last prototype test ends',
      '最后一轮测试没完就开模',
      'A changed part means a changed mold.',
      '零件一改，模具也要改。',
    );
  if (r && st.finish && st.rounds > 1 && (st.sheet || st.cnc))
    early(
      'rawProto',
      'Finish on the last prototype only',
      '只有最后一轮样品做表面处理',
      'Color and fit after coating are seen later.',
      '颜色和喷后配合要晚些才看到。',
    );
  if (st.stage < 2)
    add(
      's2',
      N('Supplier chosen before the start', '开始前就定好供应商'),
      { stage: 2 },
      N('Only if drawings and quotes are ready.', '前提是图纸和报价都齐了。'),
    );
  add(
    'w2',
    N('Start two weeks later', '晚两周开始'),
    { start: iso(day(st.start) + 14) },
    N('Shows the effect of the holidays.', '可以看出假期的影响。'),
  );
  return o;
}

// The schedule check sent to one supplier. q: a plan result, dir: 'fwd' or 'back', part: [id, en, zh], todayDay: day number.
export function supplierMessage(st, q, dir, part, todayDay, l) {
  const z = l === 'zh',
    f = (n) => fmt(n, l),
    fwd = dir === 'fwd' || q.latest < todayDay,
    to = part[0],
    mine = (...a) => to === 'all' || a.includes(to),
    D = (id) => q.by[id] && (fwd ? [q.by[id].es, q.by[id].ef] : [q.by[id].ls, q.by[id].lf]),
    o = [],
    when2 = [],
    name = st.name || (z ? '定制产品' : 'custom product'),
    M = (en, zh, id, i = 1) => {
      const d = D(id);
      if (d) when2.push([d[i], '- ' + (z ? zh : en) + (z ? '：' : ': ') + f(d[i])]);
    };
  const late = fwd && q.finish > q.need,
    ship = z
      ? `目的地${NM(l, DESTS[st.dest])}，走${NM(l, MODES[st.mode])}。`
      : `Destination: ${NM(l, DESTS[st.dest])}. Freight: ${NM(l, MODES[st.mode]).toLowerCase()}. `;
  o.push(
    z ? `排期确认：${name}，${num(st.qty)} 套` : `Schedule check: ${name}, ${num(st.qty)} products`,
    '',
    z ? '您好：' : 'Hello,',
    '',
    (to !== 'all'
      ? z
        ? `这份排期只说${part[2]}。`
        : `This is the schedule for the ${part[1].toLowerCase()}. `
      : late
        ? z
          ? `我们希望货在 ${f(q.need)} 前到，但按下面的日期要到 ${f(q.finish)}。${ship}请告诉我们哪几步能缩短。`
          : `We want the goods by ${f(q.need)}. With the dates below they arrive on ${f(q.finish)}. ${ship}Please tell us which steps can be shorter. `
        : z
          ? `货要在 ${f(q.need)} 前到。${ship}`
          : `The goods must arrive by ${f(q.need)}. ${ship}`) +
      (z
        ? '我们按下面的日期安排，请逐条确认，做不到的请写您能做到的日期：'
        : 'Our plan uses the dates below. Please confirm each one or give the date you can meet.'),
    '',
  );
  if (mine('metal', 'pcb', 'plastic'))
    for (let i = 1; i <= st.rounds; i++)
      M(st.rounds > 1 ? `Prototype ${i} finished` : 'Prototype finished', st.rounds > 1 ? `第 ${i} 轮样品做完` : '样品做完', 'build' + i);
  if (mine('plastic')) M('First molded parts', '模具首件', 'mold');
  if (mine('pack')) M('Packaging prototype finished', '包装样做完', 'packS');
  if (mine('metal', 'pcb', 'plastic')) M('Batch deposit paid', '批量定金到账', 'payB');
  if (mine('metal')) M('Metal parts of the batch finished', '批量金属件做完', st.finish && q.by.finishB ? 'finishB' : 'make');
  if (mine('pcb')) M('Circuit boards finished', '电路板做完', 'pcba');
  if (mine('plastic')) {
    M('Molded parts finished', '注塑件做完', 'molded');
    M('3D printed parts finished', '3D 打印件做完', 'printB');
  }
  if (mine('pack')) M('Packaging delivered', '包装到厂', 'packR');
  if (to === 'all') {
    M('Assembly finished', '组装完', 'assy');
    M('Inspection finished', '验货完', 'inspect');
    M('Goods handed to the carrier', '货交给承运人', 'freight', 0);
  }
  o.push(
    ...when2.sort((a, b) => a[0] - b[0]).map((x) => x[1]),
    '',
    T(l, 'Please also tell us:', '另外请告诉我们：'),
    ...(z
      ? [
          '春节和国庆的停工日期，节前最后接单日，节后第一批出货日',
          '哪些材料或元件交期最长，要多少天',
          '目前产能，最早哪天能开工',
          '哪些事要等我们先定',
          '如果晚了，您会提前多少天通知',
        ]
      : [
          'Your closing dates for Chinese New Year and National Day, the last day for orders before, and the first shipping day after',
          'The material or part with the longest lead time, in days',
          'Your present load, and the first day you can start',
          'What you need from us, and by when',
          'How many days ahead you report a delay',
        ]
    ).map((x) => '- ' + x),
    '',
    T(l, 'Thank you.', '谢谢。'),
  );
  return o.join('\n');
}
