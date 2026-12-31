import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import defy from "../../../boards/_designs/defy.json" with { type: "json" };
import raise from "../../../boards/_designs/raise-2.json" with { type: "json" };
import iso from "../../../boards/_designs/macbook-iso.json" with { type: "json" };
import jis from "../../../boards/_designs/macbook-jis.json" with { type: "json" };
import { DesignSchema, qmkDesigns } from "../../boards/designs.ts";
import type { ApiCandidate } from "../../api/detected-keyboards.ts";
import type { BoardDefinition } from "../../boards/schema.ts";
import { NewBoardKeyboard } from "./NewBoardKeyboard.tsx";

const models = [
  ...qmkDesigns,
  { name: "Apple MacBook ISO", search: "ISO", maker: "Apple", ...DesignSchema.parse(iso) },
  { name: "Apple MacBook JIS", search: "JIS", maker: "Apple", ...DesignSchema.parse(jis) },
  { name: "Dygma Defy", search: "Defy", maker: "Dygma", ...DesignSchema.parse(defy) },
  { name: "Dygma Raise 2 (ANSI)", search: "Raise 2", maker: "Dygma", ...DesignSchema.parse(raise) },
] as const;

const clues = {
  Voyager: "Four rows and two angled thumb keys on each half.",
  "ErgoDox EZ": "Six thumb keys on each half. For this 76-key version, choose LAYOUT_ergodox.",
  Charybdis: "Four rows of six keys per hand. The right trackball takes the place of two thumb keys.",
  ISO: "Look for an L-shaped Return and an extra key beside the short left Shift.",
  JIS: "Look for a tall Return and language keys on both sides of the short space bar.",
  Defy: "Seven staggered columns and eight thumb keys on each half.",
  "Raise 2": "The number row splits between 6 and 7. Four extra keys sit below the split space bar.",
};

const norm = (text: string) => text.toLowerCase().replace("digma", "dygma").replace("4x6", "4×6").trim();
const none = new Set<number>();
type Model = (typeof models)[number];

function matchesName(model: Model, term: string) {
  const name = model.search === "Charybdis" ? "Bastard Keyboards " + model.name : model.name;
  return norm(name).includes(term);
}

export function matchingModels(query: string) {
  const term = norm(query);
  return term.length < 2 ? [] : models.filter(model => matchesName(model, term));
}

type GuideProps = { query: string; results: readonly ApiCandidate[]; onFind: (text: string) => void };

export function KeyboardGuide({ query, results, onFind }: GuideProps) {
  const matches = matchingModels(query);
  const options = matches.length ? matches : models;
  const [expanded, setExpanded] = useState(matches.length > 0);
  const [choice, setChoice] = useState("");
  const index = Math.max(0, options.findIndex(model => model.name === choice));
  const model = options[index];
  if (!model || (query.trim() && !matches.length)) return null;
  const move = (step: number) => setChoice(options[(index + step + options.length) % options.length]?.name ?? "");
  return (
    <details className="keyboard-guide" open={matches.length > 0} onToggle={event => setExpanded(event.currentTarget.open)}>
      <summary>{matches.length ? "Compare with your keyboard" : "Identify your keyboard by its shape"}</summary>
      {expanded ? <>
        <div className="guide-controls">
          {options.length === 1 ? <strong>{model.name}</strong> : <>
            <button className="sheet-action" type="button" aria-label="Previous design" onClick={() => move(-1)}><ChevronLeft size={18} /></button>
            <select aria-label="Keyboard design" value={model.name} onChange={event => setChoice(event.target.value)}>
              {options.map(item => <option key={item.name}>{item.name}</option>)}
            </select>
            <button className="sheet-action" type="button" aria-label="Next design" onClick={() => move(1)}><ChevronRight size={18} /></button>
          </>}
        </div>
        <DesignPreview model={model} results={results} onFind={onFind} />
      </> : null}
    </details>
  );
}

function DesignPreview({ model, results, onFind }: Omit<GuideProps, "query"> & { model: Model }) {
  const { keys, display, search } = model;
  const middle = (Math.max(...keys.map(k => k.x + k.w)) + Math.min(...keys.map(k => k.x))) / 2;
  const hands: BoardDefinition["hands"] = { left: [], right: [] };
  keys.forEach((key, i) => hands[key.x + key.w / 2 < middle ? "left" : "right"].push(i));
  return <>
    <figure className="setup-preview">
      <div inert>
        <NewBoardKeyboard board={{ keys, hands, fingers: {}, rows: [] }} display={display} mode="preview"
          homeRow={null} mapped={null} placed={none} onPickRow={() => {}} />
      </div>
      <figcaption aria-live="polite">{clues[search]}</figcaption>
    </figure>
    {"targets" in model ? (
      results.some(item => model.targets.some(id => id === item.id)) ? <p>Check the model and controller in the QMK results below.</p> :
      <button type="button" className="button" onClick={() => onFind(search)}>Find {search} in QMK</button>
    ) : <p>Preview only. {model.maker === "Dygma"
      ? <>Use <a href="https://dygma.com/pages/programmable-keyboard" target="_blank" rel="noopener">Dygma Bazecor</a> to change the keys.</>
      : <>Keyloom can only remap the ANSI MacBook keyboard. <a href="https://support.apple.com/en-us/102743" target="_blank" rel="noopener">Check your layout with Apple</a>.</>}
    </p>}
  </>;
}
