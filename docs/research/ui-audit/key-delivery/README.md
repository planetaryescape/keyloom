# See which keys are saved and which reached the keyboard

The small keyboard in the saved card marks every affected position. On a split keyboard it shows both halves even when only one half fits in the editor. Use **Undo** to take back the last change. If a write finished but the keyboard went away before confirming the build, use **Verify…** to check the saved write.

![Two edited keys on opposite halves of the Corne and the option to verify the write](uncertain.png)

## Changing one timing setting can affect eight keys

On the Corne sample I changed F’s shared timing from 280 to 246 ms. The [0.90.1 card](shared-before.png) marked none of the eight affected keys. The [new card](shared-after.png) marked all eight, said **Saved here** and offered Undo and **Build and flash**. Changing [only F](one-key.png) marked one key. The earlier card marked none.

## Only a matching confirmation turns the marks green

I used four isolated sample layouts on a Mac, with automatic sync off. Each run saved a Q and P swap in the app and undid it. I supplied simulated status reports in Chromium and blocked device writes. The screenshots show the firmware write on three boards and the remapper restart on MacBook. The timings in the screenshots belong to the simulation.

| Keyboard | 1440 × 900 | 390 × 844 |
| --- | --- | --- |
| Corne | [Light](corne-1440l.png) · [Dark](corne-1440d.png) | [Light](corne-390l.png) · [Dark](corne-390d.png) |
| Glove80 | [Light](glove80-1440l.png) · [Dark](glove80-1440d.png) | [Light](glove80-390l.png) · [Dark](glove80-390d.png) |
| MacBook | [Light](macbook-1440l.png) · [Dark](macbook-1440d.png) | [Light](macbook-390l.png) · [Dark](macbook-390d.png) |
| Moonlander | [Light](moonlander-1440l.png) · [Dark](moonlander-1440d.png) | [Light](moonlander-390l.png) · [Dark](moonlander-390d.png) |

Across 16 runs I checked 256 reports. That covers 18 states on each firmware layout and ten on the MacBook, each in four views. The outline marked the two correct positions in every state. Each visible action passed a centre hit test. Phone controls measured at least 44 pixels high.

- The 16 matching confirmations alone showed **Verified**. See the [Corne](confirmed.png) and [MacBook](remapped.png).
- A [local save](two-saved.png), [older report](old-report.png), [manual step](handoff.png) and [failed sync](failed.png) kept the edit distinct from a confirmed write.
- The 12 completed writes with an unknown result offered **Verify…**. A stale failure did not offer to verify a different revision.

## Check the saved write without flashing again

I opened the same simulated Moonlander write from the saved card on desktop and from [keyboard status](status.png) on a phone.

| Step | 1440 × 900 | 390 × 844 |
| --- | --- | --- |
| Find the write | [Saved card](wide-receipt.png) | [Saved card](phone-receipt.png) |
| Check the keyboard again | [Dialog](wide-dialog.png) | [Dialog](phone-dialog.png) |
| Read the reply | [Build matched](wide-answer.png) | [Build matched](phone-answer.png) |
| Receive the status update | [Confirmed](wide-verified.png) | [Confirmed](phone-verified.png) |

Each check requested the recorded build and write, then read the reported version once. A [different build](wrong-build.png) and a [missing half](missing.png) did not confirm the edit. I cancelled [a delayed lookup](reading.png) and [changed the write ID](changed.png) before a second lookup finished. Neither attempt started a device check. Reopening the right record allowed one check.

On the command line, `keyloom sync status` gives the matching `keyloom flash --check <flash_id>` command. A later match clears the warning for that write. Sync history keeps the original failure. An interrupted transfer and a completed write awaiting confirmation have separate recovery paths. These checks used test devices and reports. No physical keyboard was flashed or restarted.
