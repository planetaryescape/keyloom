# Setup offers a choice before and after sign-in

On 2026-12-30 the compiled Linux app ran with a blank Corne layout and an isolated library. A test double for Codex started signed out, waited three seconds and reported a ChatGPT login. The picker then showed 12 model IDs from the installed CLI’s bundled catalog. Switching from the list to manual entry and back preserved the typed ID. Saving a different model kept it in Settings.

| Step 3 | 1440 × 900 | 390 × 844 |
| --- | --- | --- |
| Sign in | [Light](login-1440-light.png) · [Dark](login-1440-dark.png) | [Light](login-390-light.png) · [Dark](login-390-dark.png) |
| Choose a model | [Light](signed-1440-light.png) · [Dark](signed-1440-dark.png) | [Light](signed-390-light.png) · [Dark](signed-390-dark.png) |
| Select a server and a backup | [Light](server-1440-light.png) · [Dark](server-1440-dark.png) | [Light](server-390-light.png) · [Dark](server-390-dark.png) |

A local server refused the first model lookup. Changing the base URL cleared the test key. The second lookup reached the new URL without that key and returned two model IDs. The backup started at **No backup**. Choosing a backup and saving preserved the model, URL and backup. Switching back to **No backup** in Settings removed the backup from the file. **Skip for now** kept the saved settings.

The model and backup fields aligned at 1440 pixels. At 320 pixels the form fit without horizontal scrolling. The Settings picker kept its actions within the viewport at 320 × 580, 390 × 844, 960 × 260 and 1440 × 900. Escape returned focus to **Change**.

The [limit test](../../../../test/app/provider-fallback.test.ts) used a local server that returned HTTP 429. Only an explicit backup let the request reach the second provider. These checks used no real account sign-in or paid generation.
