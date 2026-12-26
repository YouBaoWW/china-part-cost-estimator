// Fields of a quotation in the project record.
import { str, numb, int, bool, date, list, obj, one } from './check.mjs';
import { COST_CODES, MODES } from './ship-fields.mjs';

export const LEAD = obj(
  {
    days: numb('Days.', { nul: true, min: 0, max: 400 }),
    basis: one(
      [
        ['calendar_days', 'days'],
        ['business_days', 'working_days', '工作日'],
      ],
      'Kind of days.',
      { nul: true },
    ),
    starts_on: one(
      [
        ['order_confirmation', 'order'],
        ['payment', 'deposit', 'deposit_received'],
        ['design_approval', 'drawing_approved'],
        ['parts_received'],
        ['unstated'],
      ],
      'Event from which the days run.',
      { def: 'unstated', quiet: true },
    ),
  },
  'Lead time.',
  { nul: true },
);
const M = (d, o = {}) => numb(d, { nul: true, min: 0, ...o });
// What the words mean, so that a wrong word can be corrected by the reader and not by a guess.
export const STATE = one(
  [
    ['amount'],
    ['included', 'in price', '已含', '含'],
    ['excluded', 'not included', '不含', '未含'],
    ['unknown', 'not stated', '没写'],
    ['not_applicable', 'n/a', 'not needed', '不需要'],
  ],
  'amount: an extra sum. included: in the price. excluded: the buyer pays it elsewhere. unknown: not stated. not_applicable: the product does not need it.',
  {
    req: true,
    sense: {
      amount: 'an extra sum',
      included: 'it is in the price',
      excluded: 'it is not in the price and the buyer pays it',
      unknown: 'the supplier did not say',
      not_applicable: 'the product does not need it',
    },
  },
);
export const CURRENCY = (d, o = {}) => str(d, { nul: true, max: 20, currency: true, ...o });
export const PER = one(
  [
    ['set', 'product', 'per set', '套', '每套'],
    ['piece', 'part', 'each piece', '件', '每件'],
    ['unstated', 'unknown'],
  ],
  'set: the price is for one complete product. piece: for one part. unstated: the words do not say.',
  { nul: true },
);
export const QUOTE = obj(
  {
    id: str('Id of the quotation, for example "A".', { req: true, min: 1, max: 60 }),
    supplier: str('Supplier.', { nul: true, max: 200, aka: ['party'] }),
    reply_id: str('Reply in the record from which price, term and lead time are taken.', { nul: true, max: 60 }),
    rev: int('Revision that was quoted. null: not stated.', { nul: true, min: 0 }),
    quantity: int('Quantity that was quoted. Left out: the quantity of the comparison.', { nul: true, min: 1 }),
    unit_price: M('Price per product.'),
    price_per: PER,
    lot_price: M('Price for the whole quantity, when no unit price was given.'),
    currency: CURRENCY('Currency, for example USD or CNY.'),
    vat_included: bool('13% Chinese VAT in the price. null: not stated.', { nul: true }),
    trade_term: str('Trade term with place, for example "FOB Shenzhen".', { nul: true, max: 120 }),
    cost_lines: list(
      obj(
        {
          code: one(
            COST_CODES.map((c) => [c]),
            'Kind of cost.',
            { req: true },
          ),
          state: STATE,
          amount: M('Sum, in the currency of the quotation.'),
          per: one(
            [
              ['order', 'once'],
              ['unit', 'each'],
            ],
            'Per order or per product.',
            { def: 'order', quiet: true },
          ),
          quote: str('Exact words.', { nul: true, max: 1000 }),
        },
        'One cost line.',
      ),
      'What the supplier says about each kind of cost. Left out ones follow from the trade term or are unknown.',
      { def: [], quiet: true, max: 40 },
    ),
    importer: str('For DDP: the importer that the supplier named.', { nul: true, max: 200 }),
    freight_mode: one(MODES, 'Freight mode in the quotation.', { nul: true }),
    material: str('Material in the quotation.', { nul: true, max: 200 }),
    lead_time: LEAD,
    valid_until: date('Last valid day.', { nul: true }),
    minimum_order: int('Minimum order.', { nul: true, min: 1 }),
    payment: str('Payment steps.', { nul: true, max: 500 }),
    supersedes: str('Id of an older quotation that this one replaces.', { nul: true, max: 60 }),
    quality_clause_accepted: bool('Did the supplier accept repair or refund for faulty parts? null: not stated.', { nul: true }),
    nothing_added: bool(
      'true: the supplier confirmed in writing that this price without VAT is what is paid, and that no tax is added on payment. null: not stated.',
      { nul: true },
    ),
    quote: str('Exact words of the quotation.', { nul: true, max: 4000 }),
    words_reason: str('One sentence of reason, when a number in the exact words belongs to no field: what it means. The buyer reads it.', {
      nul: true,
      max: 600,
    }),
  },
  'One quotation. Leave unknown facts null.',
);
