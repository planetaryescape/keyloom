import { need } from "./page.ts";

const film = need<HTMLDialogElement>("#film");
const video = need<HTMLVideoElement>("#film video");
for (const opener of document.querySelectorAll<HTMLAnchorElement>("a[data-film]")) {
  opener.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    film.showModal();
    void video.play().catch(() => undefined);
  });
}
need("#film-close").addEventListener("click", () => film.close());
film.addEventListener("click", (event) => { if (event.target === film) film.close(); });
film.addEventListener("close", () => video.pause());
