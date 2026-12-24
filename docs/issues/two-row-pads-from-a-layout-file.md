# A pad with fewer than three rows can't be added from a layout file

Status: fixed in `3ac84642` on `fix/open-issues`, 2026-12-23 (D-753). `handColumns` in `src/boards/derive/heuristics.ts` now treats all columns as finger columns with no thumbs when a hand has no column of three or more keys. Covered by `test/boards/local-file.test.ts` and verified via CLI `keyboard add-file` on a 6-key 2-row pad.

`deriveFingers` counts a column of fewer than three keys as thumb keys. A 6-key or 12-key pad with one or two rows then has no finger rows, so there is no home row to pick, and `keyboard add-file` and the page's import refuse the file. The message says why.

To reproduce, add a QMK `info.json` with 6 keys in 2 rows:

```sh
keyloom keyboard add-file pad.json
```

A fix needs a rule for boards with no block of finger columns. One option is to make each row a finger row when no column has three keys, and to assign no thumbs.
