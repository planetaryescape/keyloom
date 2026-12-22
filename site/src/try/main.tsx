import { createRoot } from "react-dom/client";
import { LayoutDetailSchema } from "../../../src/api/http.ts";
import sample from "../generated/try.json";
import { Bench } from "./Bench.tsx";
import { answerRequests, Library } from "./library.ts";
import "../../../src/web/fonts/fonts.css";
import "../../../src/web/tokens.css";
import "../../../src/web/app.css";
import "../../../src/web/shell/shell.css";
import "./bench.css";

const root = document.getElementById("bench");
if (root === null) throw new Error("the page has nowhere to put the editor");
const library = new Library(LayoutDetailSchema.pick({ document: true, board: true, geometry: true }).parse(sample));
window.fetch = answerRequests(library, window.fetch.bind(window));
createRoot(root).render(<Bench library={library} />);
