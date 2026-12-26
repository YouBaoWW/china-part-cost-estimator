# Inputs

A path counts from the folder of the request file. Dates are YYYY-MM-DD. Unknown is null. A field that is not listed here is an error.

## read_part_file

Not needed for a price: estimate_cost reads the file itself. Measures one STEP or DXF file: process, sheet thickness, flat size, bends, holes, volume, how each DXF layer was read, and problems such as an open outline. It does not read PDF drawings, tolerances, threads or notes.

- `file` (needed): string. Path of a STEP (.step, .stp) or DXF file.
- `drawing_unit`: `auto`, `mm`, `inch`. Only for a DXF that states no unit. An error if the file states another unit. Typed sizes are always in mm.
- `close_gaps_mm`: number. Close gaps in a DXF outline up to this size.
- `dxf_layers`: object. For a DXF: what a layer holds, by its name in the file, for example {"FOLD": "bend"}. Left out: read from the name.
- `bend_k_factor`: number. For a STEP file of a bent part: K factor used for the flat size. Left out: a table by thickness, 0.38 to 0.5.
- `detail`: `concise`, `detailed`. concise: about 4000 characters. detailed: up to 20000.

Example:

```json
{
  "file": "plate.dxf"
}
```

## estimate_cost

Not for comparing real quotations and not for dates (plan_schedule). Estimates the price and the delivered cost of 1 to 1,000 products with custom parts made in China: sheet metal, CNC, 3D printing, vacuum casting, soft-tool molding, laser-cut plastic. Takes STEP or DXF files, or dimensions. Returns the price of an online platform and of a factory side by side, a range, cost lines, all freight modes and the weakest numbers. Where the result says reference_only, it is no better than your own estimate: say so. It is not a quotation.

- `project`: string or object. Path to project.json, or the record itself. Parts, quantity, destination and freight are taken from it. Fields of the request win.
- `name`: string. Product name.
- `parts`: array. Custom parts; length_mm and width_mm of sheet metal are the flat size before bending.
  - `id`: string. Short id of the part, repeated in the result.
  - `name`: string. Part name.
  - `file`: string. Path of a STEP (.step, .stp) or DXF file. Leave out when you give the dimensions.
  - `body`: integer. For a file with several bodies or outlines: the number of the one to price, from 1. An outline of a DXF is then one piece. Left out: every body is a part.
  - `drawing_unit`: `auto`, `mm`, `inch`. Only for a DXF that states no unit. An error if the file states another unit. Typed sizes are always in mm.
  - `bend_k_factor`: number. For a STEP file of a bent part: K factor used for the flat size. Left out: a table by thickness, 0.38 to 0.5.
  - `close_gaps_mm`: number. Close gaps in a DXF outline up to this size.
  - `dxf_layers`: object. For a DXF: what a layer holds, by its name in the file, for example {"FOLD": "bend"}. Left out: read from the name.
  - `process`: `auto`, `sheet_metal`, `cnc_milling`, `cnc_turning`, `printing_3d`, `laser_cut_plastic_or_wood`, `vacuum_casting`, `injection_molding_soft_tool`. How the part is made. auto reads it from the shape.
  - `material`: `STEEL_SPCC`, `STEEL_SGCC`, `SS_304`, `SS_316L`, `AL_5052`, `AL_6061`, `AL_7075`, `STEEL_C45`, `BRASS`, `COPPER_C110`, `TITANIUM_TC4`, `PC`, `ACRYLIC`, `MDF`, `RESIN_PU_CAST`, `POM`, `ABS`, `RESIN_SLA`, `NYLON_PA12_MJF`, `STEEL_316L_SLM`, `NYLON_SLS`, `PLA_FDM`, `ABS_FDM`, `ASA_FDM`, `TPU_FDM`, `NYLON_CF_FDM`, `TITANIUM_TC4_SLM`. Material.
  - `finish`: `none`, `powder_coat`, `anodize_clear`, `anodize_color`, `zinc_plate`, `brush`, `bead_blast`, `passivate`, `spray_paint`. Surface finish. Default: "none".
  - `pre_finish`: `brush`, `bead_blast`. A finish done before the main one. Example: pre_finish bead_blast, finish anodize_clear.
  - `quantity_per_product`: integer. Pieces of this part in one product. With body it is the exact number. Without body, equal bodies in one file count as well. Default: 1.
  - `length_mm`: number. Length. For sheet metal: flat length before bending.
  - `width_mm`: number. Width. For sheet metal: flat width before bending.
  - `height_mm`: number. Height of a milled or printed part.
  - `thickness_mm`: number. Sheet thickness.
  - `diameter_mm`: number. Outside diameter of a turned part.
  - `volume_percent`: number. Volume of the finished part as a share of its bounding block or bar. Sheet metal and boards: the metal that remains of the flat rectangle after notches and openings.
  - `cut_length_mm`: number. Sheet metal and boards given by dimensions: length of all cuts, when notches or openings are not in holes.
  - `holes`: integer. Number of holes, for a part given by dimensions.
  - `hole_diameter_mm`: number. Diameter of these holes.
  - `sides_machined`: integer. Clampings of a milled part.
  - `bends`: integer. Number of bends. For a file: leave out to use the file.
  - `folded_size_mm`: array. Outside size after bending, three sides. It sets the freight weight.
  - `tapped_holes`: integer. Tapped holes.
  - `countersinks`: integer. Countersinks. Left out: the number in the STEP file, or 0.
  - `pressed_hardware`: integer. Pressed nuts and studs, with hardware.
  - `weld_length_mm`: number. Total weld length.
  - `tolerance_mm`: `standard`, `0.05`, `0.02`, `0.01`, `0.005`. Tightest tolerance on the drawing, as ± mm. standard is ±0.1 or wider. Default: "standard".
  - `spot_welds`: integer. Spot welds.
  - `heat_treatment`: `none`, `quench_and_temper`, `carburize`, `nitride`. Heat treatment of carbon steel.
  - `laser_marking`: boolean. A laser-marked logo or text.
  - `silk_screen_colors`: integer. Silk-screen print: number of colors.
  - `measurement_report`: boolean. A measurement report for this part design.
  - `wire_cut_mm2`: number. Cut face area made by slow-wire EDM.
  - `side_actions`: integer. Injection molding: side actions of the tool, for undercuts.
  - `sheet_price_cny_per_m2`: number. Laser-cut plastic or wood: price of the board.
  - `tight_tolerance`: boolean. Old name. false is the same as leaving it out. For true give tolerance_mm instead.
- `bought_items`: array. Bought items, circuit boards, cables, packaging, assembly.
  - `id`: string. Short id, repeated in the result.
  - `name` (needed): string. Name of the item.
  - `kind`: `bought`, `circuit_board`, `cable`, `packaging`, `assembly`, `other`. What it is. Default: "bought".
  - `unit_price_usd`: number. Your price for one piece. Leave out or null when there is no price: it is then listed as unknown, never counted as 0.
  - `one_time_usd`: number. One-time cost, for example a stencil or tool.
  - `quantity_per_product`: integer. Pieces in one product.
  - `weight_kg`: number. Weight of one piece.
  - `minutes_per_product`: number. For kind assembly: working minutes for one product. Priced at the assembly rate.
  - `customs_material`: `electronic`, `steel`, `aluminum`, `copper`, `plastic`. Which duty rate it follows when parts are declared by material.
- `seller`: `online_platform`, `factory`. Who makes the custom parts; left out: both prices. online_platform: pooled orders with an instant price (JLCCNC, JLC3DP, PCBWay). factory: a shop that sets up for this order, also a print service that quotes each order.
- `quantities`: array. Numbers of products to price, 1 to 1000. The first one is the main answer. Needed when no project is given or the project does not hold it.
- `destination`: object or string. Where the goods go; duty rates are stored for the US, the EU and GB. Needed when no project is given or the project does not hold it. A text alone is read as country.
  - `country` (needed): string. Two-letter code. Duty rates are stored for the US, the EU and GB. Other countries need customs.duty_rate_percent.
- `freight`: object or string. How the goods travel. Needed when no project is given or the project does not hold it. A text alone is read as mode.
  - `mode` (needed): `courier`, `air_freight`, `sea_lcl`, `ex_works`. courier, air_freight, sea_lcl (shared container) or ex_works (collected at the factory).
  - `quoted_usd`: number. Freight price quoted to you for the whole order. State quote_includes with it.
  - `quoted_on`: string. Date of that quote.
  - `quote_includes`: `freight_only`, `freight_and_clearance`, `freight_clearance_and_duty`. What the quoted price covers. Left out: customs clearance and duty are added, with a warning.
  - `quoted_for_quantity`: integer. Number of products that quote is for. Left out: the first quantity. Other quantities get calculated freight.
  - `remote_area`: boolean. Courier delivery to a remote area.
  - `lithium_battery`: `none`, `inside_product`, `packed_with_product`, `dangerous_goods`. Lithium battery in the goods.
- `customs`: object. Customs.
  - `class`: `parts_by_material`, `finished_electronics`, `own_rate`. How the goods are declared. Default: "parts_by_material".
  - `duty_rate_percent`: number. Total duty rate from a customs broker.
- `chinese_vat`: `export_without_vat`, `domestic_with_vat`. Chinese price without VAT (export) or with 13% VAT (domestic). Ask which one a Chinese quotation is before comparing. Default: "export_without_vat".
- `first_order`: object. One-time costs of a first order. What is left out is listed as unknown, never counted as 0.
  - `prototype_products`: integer. Products made as prototypes in one round.
  - `prototype_rounds`: integer. Prototype rounds.
  - `prototypes_usd`: number. Your price for all prototypes.
  - `prototype_freight_usd`: number. Your price for prototype freight and duty.
  - `fixtures_usd`: number. Fixtures.
  - `molds_usd`: number. Molds that are not priced as a part.
  - `inspection_days`: number. Inspector days before shipment.
  - `inspection_usd`: number. Your price for the inspection.
  - `certification_usd`: number. Certification and laboratory tests.
  - `cargo_insurance`: boolean. false: no cargo insurance.
  - `bank_fee_usd`: number. Bank fees.
- `rate_overrides`: object. Your own values by rate id, from list_assumptions. They have no range.
- `detail`: `concise`, `detailed`. concise: about 4000 characters. detailed: up to 20000.

Example:

```json
{
  "name": "Sensor tray",
  "parts": [
    {
      "process": "sheet_metal",
      "length_mm": 240,
      "width_mm": 160,
      "thickness_mm": 1.5,
      "bends": 4,
      "holes": 6,
      "material": "AL_5052",
      "finish": "powder_coat"
    }
  ],
  "seller": "online_platform",
  "quantities": [
    50,
    100
  ],
  "destination": {
    "country": "DE"
  },
  "freight": {
    "mode": "air_freight"
  }
}
```

## list_assumptions

Not needed for a normal estimate: each result names its weakest numbers. Lists the stored rates (cost) or durations (schedule) with range, source link, date and evidence. The full list does not fit into one result: ask with group, evidence or ids.

- `tool` (needed): `cost`, `schedule`. Which numbers.
- `evidence`: `any`, `sourced`, `partly_guess`, `guess`, `constant`. Only numbers with this kind of evidence.
- `group`: `sheet`, `mat`, `cnc`, `fin`, `online`, `print`, `fee`, `ship`, `duty`, `once`, `constant`, `prep`, `proto`, `make`, `rule`, `days_ship`, `cny`. Only one group.
- `ids`: array. Only these ids.
- `detail`: `concise`, `detailed`. concise: up to 4000 characters. detailed: up to 20000.

Example:

```json
{
  "tool": "cost",
  "evidence": "guess"
}
```
