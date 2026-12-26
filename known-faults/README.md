# Known faults: files and requests

Each folder holds the small drawings, project records and requests that show one known fault. The number of the folder is the number of the issue. `cases.json` names the correct result of every request.

```
npm ci
npm run build
node known-faults/check.mjs
```

The program prints one line per request, `right` or `WRONG` with the difference. A case with `fixed_in` in `cases.json` belongs to a corrected fault. The exit code is 1 when such a fault is back. A path as argument chooses another `ruan.mjs`, for example one from a release.

One request alone:

```
node ruan.mjs estimate_cost known-faults/02-bend-layer-named-window/window-frame-bend.request.json --format md
```

Faults 9 and 17 are seen only in a web page, faults 7 and 8 in a web page and on the command line. Their issues name the page and the project record to open. The two requests of fault 7 are not in `cases.json`, because a file that 7.0.0 has saved cannot show if a later version saves correctly.

Faults 1 to 20 are planned for version 7.1.0. Faults 21 to 24 are not planned for a version yet.

## Other known faults, without an issue

These were found in checks of 7.0.0. The list holds what we know, not everything that is wrong. If one of them is in your way, open an issue.

| Where | Fault |
|---|---|
| `estimate_cost`, DXF | With `"body": 2` the other plates of the drawing are left out, and the result does not say so |
| `estimate_cost` | For a country without a stored duty rate there is no price. The error does not say that a request with `"freight": "ex_works"` gives the factory price |
| `estimate_cost` | A bought item named lithium battery does not lead to the question how the battery travels |
| `estimate_cost` | The text says that the platform price does not count holes. For a STEP file it changes with the holes |
| `estimate_cost` | The number of custom parts in one product leaves out a part without a price |
| `estimate_cost` | In the JSON result, a custom part without a process is named as a bought item without a price |
| `estimate_cost` | A note says that the published prices are mostly for 10 to 100 products. It is about half of them |
| `estimate_cost` | For a sheet metal part without a material the program can choose aluminum 6061 and then warn that 6061 cracks in a bend |
| `estimate_cost`, DXF | A drawing with 1,000 different plates takes 41 to 45 seconds |
| `plan_schedule` | A product that has only laser-cut plastic or wooden parts is refused |
| `list_assumptions` | The table of `--format md` does not show sources and dates. 13 factors for the spread of published prices carry a page date without a page |
| All functions | The short result is sometimes longer than 4,000 characters |
| Cost page | In the built-in example, printing and the CSV file do nothing |
| Cost page | A quantity that the page cannot read is reported as missing in the project |
| Cost page | For a country that it does not know, the page shows a price, and the text of "Copy for AI" says that there is no result |
| Project records | A number that was only said goes before a settled one when it stands first |
| Delivery date page | The copied text does not say that the marked contents and the start date of today are defaults |
| Decision map | Step 3 does not show that somebody objected to a settled answer |

All parts and records are invented. A `*.project.json` file is a project record. Files named `saved-by-7.0.0.project.json` were written by the web page of that version.
