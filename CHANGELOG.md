# Changelog

From 7.0.0 on, the version number follows [Semantic Versioning](https://semver.org/): the first number changes when a field or a function is removed or renamed, the second when results change or something is added, the third for corrections of text and packaging.

## 7.0.0 - 2026-12-26

First public version. Versions 1 to 6 were internal steps, made on December 24 and 25, 2026. They were not published.

### Content

- Four functions: `read_part_file`, `estimate_cost`, `plan_schedule`, `list_assumptions`. The command line program, the MCP server and the web pages use the same code.
- Three offline web pages in English and Chinese: part cost, delivery dates, decision map.
- Three skills: two with the program, and the checklist `check-china-factory-order` without a program.

### Known faults

24 faults have an issue and files in `known-faults/`. `known-faults/README.md` lists other known faults without an issue.
