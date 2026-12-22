# Every generated kanata config names BK in a comment

Status: open.

Found 2026-12-22 on 0.98.0. `DEVICE_COMMENT` in `src/firmware/kanata/generate.ts` writes this line into every user's `keyloom.kbd`:

```
;; The built-in keyboard only: BK's external boards stay with their own firmware.
```

It should say "your external boards". Check whether the generated file's hash or a test fixture includes the line before changing it.
