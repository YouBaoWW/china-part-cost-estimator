# Inputs

A path counts from the folder of the request file. Dates are YYYY-MM-DD. Unknown is null. A field that is not listed here is an error.

## plan_schedule

Not for prices. Says if a small batch made in China can arrive by a date, from drawings to delivery, with Chinese holidays: arrival with typical times and with a reserve, latest start, the steps that set the date, and changes that would meet it. With count_working_days alone it only counts official Chinese working days between two dates.

- `project`: string or object. Path to project.json, or the record itself. Quantity, processes, dates, promises and closing days are taken from it. Fields of the request win.
- `name`: string. Product name.
- `start_date`: string. First day of work. Left out: today.
- `needed_by`: string. Day the goods must have arrived. Left out: the answer says how long it takes and when the goods arrive, and feasible is null.
- `count_working_days`: object. Only counts Chinese working days, by the official holiday list. Give two of first_day, last_day, days. No other field is needed.
  - `first_day`: string. First day that counts.
  - `last_day`: string. Last day that counts.
  - `days`: integer. Working days, first and last day counted.
- `quantity`: integer. Products in the batch. Needed when no project is given or the project does not hold it.
- `pieces_per_product`: integer. Pieces of the most repeated metal part in one product. The batch time counts pieces. Default: 1.
- `prototype_rounds`: integer. Rounds of prototypes before the batch. Default: 2.
- `already_done`: `nothing`, `drawings`, `supplier_chosen`, `prototype_approved`, `mold_approved`. The last thing that is finished on the start date. Default: "nothing".
- `product`: object. What the product consists of. Everything left out counts as false. Needed when no project is given or the project does not hold it.
  - `sheet_metal`: boolean. Sheet metal parts.
  - `cnc_parts`: boolean. Milled or turned parts.
  - `printed_3d`: boolean. 3D printed parts in the batch.
  - `molded_parts`: boolean. Injection molded parts. Adds the mold.
  - `vacuum_cast_parts`: boolean. Vacuum cast parts, up to about 200.
  - `silicone_parts`: boolean. Molded silicone parts.
  - `cables`: boolean. Cable assemblies.
  - `soft_case`: boolean. Sewn or foamed case.
  - `surface_finish`: boolean. Powder coat, anodize or plating on metal parts.
  - `finish_type`: `powder_coat`, `anodize`, `bead_blast`, `hard_anodize_or_nickel`, `chrome`. Sets the time of the finish. Left out: powder coat or anodize.
  - `cosmetic_finish`: boolean. Visible metal surfaces must match in color and be free of marks. Uses times from real cosmetic batches, which are much longer.
  - `circuit_board`: boolean. Assembled circuit boards.
  - `electronics_not_in_stock`: boolean. Some electronic parts are not in stock and set the time.
  - `radio`: `none`, `certified_module`, `own_design`. Radio in the product. Sets the time of the approval tests.
  - `battery`: `none`, `tested_cell`, `new_pack`. new_pack adds the UN 38.3 transport test.
  - `approval_tests`: boolean. US and EU approval tests are still to be done.
  - `assembly`: boolean. The factory assembles and tests the product.
  - `running_test`: boolean. Running test of 2 to 7 days before packing.
  - `packaging`: boolean. Printed packaging is made for the product.
  - `inspection`: boolean. Inspection before shipment.
- `destination`: `US_EAST`, `US_WEST`, `DE`, `NL`, `EU_NORTH`, `GB`, `CA_WEST`, `CA_EAST`, `AU`. Where the goods go. Needed when no project is given or the project does not hold it.
- `freight_mode`: `courier`, `air_freight`, `sea_lcl`, `rail`. How the batch travels. Needed when no project is given or the project does not hold it.
- `order_style`: `factory`, `instant_quote_site`. instant_quote_site: price on upload, no search for a supplier. Card payment and a file check of one day are counted.
- `extra_steps`: array of `contract`, `export_papers`, `laboratory_queue`. Steps to count as well. For example a contract, export papers, the queue at the laboratory in peak months.
- `setbacks`: array of `failed_approval_test`, `failed_inspection`, `mold_changed_again`. Setbacks to count in the plan. The result always shows what each would cost.
- `customs_check`: `none`, `documents`, `x_ray`, `doors_opened`, `full_examination`, `biosecurity`. A customs check to count in the plan.
- `risks_taken`: array of `batch_before_tests`, `electronics_early`, `packaging_early`, `tests_early`, `mold_early`, `finish_last_prototype_only`. Steps started early, each with a risk.
- `status_date`: string. Today, or the day of the last news. Steps that are not finished start on or after it.
- `actual_dates`: object. Day on which a step was finished, by step id. The ids stand in steps[].id of an earlier result.
- `promised_dates`: object. Day on which a supplier promises to finish a step, by step id as in steps[].id.
- `prototype_decision`: `pending`, `accepted`. Has the buyer accepted the prototype? pending: the deposit gets no planned day.
- `factory_closing`: array. Closing dates stated by the factory. They replace the usual New Year closing.
  - `from` (needed): string. First closed day.
  - `to` (needed): string. Last closed day.
- `duration_overrides`: object. Your own durations by id, from list_assumptions.
- `detail`: `concise`, `detailed`. concise: up to 4000 characters. detailed: up to 20000.

Example:

```json
{
  "start_date": "2027-01-04",
  "needed_by": "2027-06-30",
  "quantity": 50,
  "prototype_rounds": 2,
  "already_done": "nothing",
  "product": {
    "sheet_metal": true,
    "surface_finish": true,
    "circuit_board": true,
    "assembly": true
  },
  "destination": "US_EAST",
  "freight_mode": "air_freight"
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
