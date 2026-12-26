// Fields of a shipment, and the names of cost lines that quotations and invoices share.
import { str, numb, int, bool, date, list, obj, any, one } from './check.mjs';
const O = (f, d, o = {}) => obj(f, d, { open: true, ...o }),
  S = (d, max = 300, o = {}) => str(d, { max, nul: true, ...o }),
  D = (d) => date(d, { nul: true }),
  M = (d) => numb(d, { nul: true, min: 0 });
export const COSTS = {
  parts: ['Parts', '零件'],
  tooling_setup: ['Tooling and setup', '模具和开机费'],
  finish: ['Surface finish', '表面处理'],
  assembly: ['Assembly', '组装'],
  test: ['Test', '测试'],
  packing: ['Packing', '包装'],
  inspection: ['Inspection', '验货'],
  inland_origin: ['Transport in China', '国内运输'],
  export_clearance: ['Export clearance', '出口报关'],
  main_freight: ['International freight', '国际运费'],
  insurance: ['Insurance', '保险'],
  import_entry: ['Import entry', '进口清关费'],
  duty: ['Duty', '关税'],
  import_tax: ['Import tax (VAT)', '进口增值税'],
  last_mile: ['Delivery to the door', '送货上门'],
  service_fee: ['Service fee', '服务费'],
  payment_fee: ['Payment fee', '付款手续费'],
};
export const COST_CODES = Object.keys(COSTS);
export const MODES = [
  ['courier', 'express', 'DHL', 'DHL express', 'FedEx', 'UPS', 'EMS', 'by courier', '快递', '国际快递'],
  ['air_freight', 'air', 'air freight', 'air cargo', 'by air', '空运'],
  ['sea_lcl', 'lcl', 'sea', 'by sea', 'ocean', 'sea freight', 'ocean freight', 'shared container', '海运', '拼箱', '海运拼箱'],
  ['sea_fcl', 'fcl', 'full container', '整柜'],
  ['rail', 'train', 'rail freight', '铁路', '中欧班列'],
];
const ACT = () =>
  O(
    { freight: M('Freight.'), entry_fees: M('Entry fees.'), duty: M('Duty.'), import_tax: M('Import tax.'), currency: S('Currency.', 3) },
    'Costs of the shipment.',
    { nul: true },
  );
export const SHIPMENT = O(
  {
    id: S('Id of the shipment: SH1, SH2 ... Every part delivery and every replacement delivery has its own.', 60),
    sent_on: D('Day on which it left.'),
    mode: one(MODES, 'How the goods travel.', { nul: true }),
    destination_country: S('Country code: US, DE, NL ... Left out: taken from the line delivery_country.', 60),
    term: S('Trade term with its place, for example "DAP Rotterdam".', 120),
    loading_date: D('Planned day of loading or pickup.'),
    arrival_date: D('Day of arrival.'),
    price: O(
      {
        unit_price: M('Price paid per product.'),
        currency: S('Currency of the price, for example USD or CNY.', 3),
        quantity: int('Products in this shipment.', { nul: true, min: 1 }),
        src: S('Source id: the invoice, order or message with the price.', 60),
        free_of_charge: bool(
          'true: nothing is paid for these goods, for example replacements. Leave unit_price out, and state in declared_value what the goods are worth.',
          { nul: true },
        ),
        why_lower: S(
          'Only when the price is lower than the record stated before: one sentence that says why this lower price is really what is paid. The buyer reads it next to the exact words.',
          600,
        ),
        before: O(
          { unit_price: M('Price.'), currency: S('Currency.', 3), from: S('Where it stood.', 60) },
          'The higher price that the record stated before. A note of the older versions.',
          { nul: true },
        ),
      },
      'The price that is really paid.',
      { nul: true },
    ),
    declared_value: M(
      'Value that shall stand on the invoice. Left out: the price paid. Goods free of charge: what they are worth, in price.currency.',
    ),
    charges: list(
      O(
        {
          code: one(
            COST_CODES.map((c) => [c]),
            'Kind of cost.',
            { req: true },
          ),
          amount: numb('Amount, in the currency of the price.', { nul: true, min: 0 }),
          in_price: bool('true: already in the unit price.', { def: false, quiet: true }),
          reason: S(
            'One sentence, when a setup fee that a quotation states is not paid, or is charged a second time: why. The buyer reads it.',
            600,
          ),
        },
        'A charge on the goods.',
      ),
      'All charges besides the unit price: tooling, packing, freight, insurance, commission. An empty list states that there are none. A setup fee that another shipment of the record declares is not repeated.',
      { nul: true, max: 60 },
    ),
    packages: list(
      O(
        {
          id: S('Number on the package.', 60),
          count: int('Number of equal packages.', { def: 1, quiet: true, min: 1, max: 10000 }),
          length_mm: numb('Outer length.', { nul: true, over: 0, max: 20000 }),
          width_mm: numb('Outer width.', { nul: true, over: 0, max: 20000 }),
          height_mm: numb('Outer height.', { nul: true, over: 0, max: 20000 }),
          gross_kg: numb('Gross weight of one package.', { nul: true, over: 0, max: 30000 }),
          net_kg: numb('Net weight of one package.', { nul: true, over: 0, max: 30000 }),
          contents: list(
            O(
              {
                item: str('Part id, or "product".', { req: true, max: 60 }),
                quantity: int('Pieces in one package.', { req: true, min: 1 }),
              },
              'Content.',
            ),
            'Content of one package.',
            { max: 200, def: [], quiet: true },
          ),
        },
        'A package.',
      ),
      'Packages as measured.',
      { max: 500, def: [], quiet: true },
    ),
    importer: O(
      {
        legal_name: S('Registered name.', 200),
        country: S('Country.', 60),
        number_on_file: bool('true: the broker holds the importer number (EIN, EORI ...). The number itself is not stored here.', {
          nul: true,
        }),
        src: S('Source id: message in which the importer agreed.', 60),
        words: S('The sentence of that message in which the company agrees to be the importer.', 1000),
        reason: S(
          'One sentence why these words mean it. Needed when they name neither the company nor the import, or hold a no, a condition or a question.',
          1000,
        ),
      },
      'Who is legally responsible for the import.',
      { nul: true },
    ),
    broker: S('Customs broker or courier.', 200),
    tariff_lines: list(
      O(
        {
          part: S('Part id, or null for the product.', 60),
          code: S('Tariff code.', 20),
          chosen_by: S('Party id of the person or broker who chose the code. An AI may not choose it.', 60),
          src: S('Source id.', 60),
          description: S('What it is, of which material, for which use. "Parts" or "sample" is not enough.', 500),
          quantity: numb('Quantity.', { nul: true, min: 0 }),
          value: M('Value.'),
          origin: S('Country of origin.', 60),
        },
        'One line of the customs entry.',
      ),
      'Goods by tariff code.',
      { max: 100, def: [], quiet: true },
    ),
    metals: list(
      O(
        {
          part: S('Part id.', 60),
          metal: one(
            [
              ['steel', '钢'],
              ['aluminum', 'aluminium', '铝'],
              ['copper', '铜'],
            ],
            'Metal.',
            { nul: true },
          ),
          kg_per_piece: M('Metal weight of one piece.'),
          melt_pour_country: S('Steel: country of melt and pour.', 60),
          smelt_country: S('Aluminum: country of primary smelting.', 60),
          cast_country: S('Aluminum: country of the last casting.', 60),
          src: S('Source id.', 60),
        },
        'Metal in a part.',
      ),
      'Metal facts for the US.',
      { max: 100, def: [], quiet: true },
    ),
    origin_mark: O(
      { on_product: S('Where and how "Made in China" stands on the product or its container.', 300), src: S('Source id.', 60) },
      'Origin mark.',
      { nul: true },
    ),
    buyer_supplied: list(
      O(
        { description: str('What was supplied.', { req: true, max: 300 }), value: M('Value.') },
        'Tool, part or design that the buyer gave to the factory free or at a lower price.',
      ),
      'Empty list: nothing was supplied.',
      { nul: true, max: 50 },
    ),
    battery: S('"none", or the type with watt-hours and UN 38.3 report.', 300),
    radio: S('"none", or module and certificate.', 300),
    mains_power: S('"none", or voltage and adapter.', 300),
    security_filing: O(
      {
        seller: S('Name and address.', 500),
        buyer: S('Name and address.', 500),
        manufacturer: S('Name and address.', 500),
        ship_to: S('Name and address.', 500),
        stuffing_location: S('Where the container is loaded.', 500),
        consolidator: S('Who loads it.', 500),
      },
      'Facts for sea freight to the US.',
      { nul: true },
    ),
    documents: list(str('File id', { max: 60 }), 'Documents.', { max: 50, def: [], quiet: true }),
    tracking: S('Tracking number.', 100),
    estimate: ACT(),
    actual: ACT(),
  },
  'Facts about one shipment.',
  { nul: true },
);
void any;
