import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://keyloom.planetaryescape.xyz",
  trailingSlash: "always",
  compressHTML: true,
  integrations: [
    starlight({
      title: "keyloom",
      favicon: "/favicon.png",
      expressiveCode: { defaultProps: { frame: "none", overridesByLang: { "sh,powershell": { wrap: true } } } },
      customCss: ["../src/web/tokens.css", "../src/web/fonts/fonts.css", "./src/styles/docs.css"],
      social: [{ icon: "github", label: "GitHub", href: "https://github.com/planetaryescape/keyloom" }],
      editLink: { baseUrl: "https://github.com/planetaryescape/keyloom/edit/main/site/" },
      lastUpdated: true,
      disable404Route: true,
      components: { SiteTitle: "./src/components/SiteTitle.astro" },
      head: [
        { tag: "meta", attrs: { property: "og:image", content: "https://keyloom.planetaryescape.xyz/og.png" } },
        { tag: "meta", attrs: { name: "twitter:image", content: "https://keyloom.planetaryescape.xyz/og.png" } },
      ],
      sidebar: [
        { label: "Start here", items: ["docs", "docs/install", "docs/quickstart"] },
        {
          label: "Change your layout",
          items: ["docs/guides/edit-keys", "docs/guides/ask", "docs/guides/connect-a-model", "docs/guides/board-review", "docs/guides/typing-lab", "docs/guides/test-typing-tasks", "docs/guides/decisions", "docs/guides/versions"],
        },
        {
          label: "Get it on the keyboard",
          items: ["docs/guides/sync", "docs/guides/flash-moonlander", "docs/guides/flash-zmk", "docs/guides/flash-ploopy", "docs/guides/macbook", "docs/guides/bluetooth"],
        },
        { label: "More keyboards", items: ["docs/guides/move-a-layout", "docs/guides/add-a-keyboard", "docs/guides/draw-your-keyboard"] },
        { label: "Run keyloom", items: ["docs/guides/mac-app", "docs/guides/control-the-app"] },
        { label: "When something breaks", items: ["docs/guides/recover", "docs/guides/verify-the-desktop-app"] },
        {
          label: "Reference",
          items: [
            "docs/reference/boards",
            "docs/reference/platforms",
            "docs/reference/privacy",
            "docs/reference/configuration",
            "docs/reference/use-the-cli",
            "docs/reference/change-ops",
            { label: "CLI commands", collapsed: true, items: [{ autogenerate: { directory: "docs/reference/cli" } }] },
          ],
        },
      ],
    }),
  ],
  vite: { server: { fs: { allow: [".."] } } },
});
