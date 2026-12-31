import { useState } from "react";
import type { BoardChoice } from "../../api/http.ts";
import { describeKey } from "../../layout/describe.ts";
import type { Layout } from "../../layout/schema.ts";
import { applyDisplayRotation } from "../keyboard/geometry.ts";
import { NewBoardKeyboard } from "./NewBoardKeyboard.tsx";

const NONE: ReadonlySet<number> = new Set();

export function SetupPreview({ board, layout }: { board: BoardChoice; layout?: Layout | undefined }) {
  const [index, setIndex] = useState(0);
  if (!board.keys || !board.hands || !board.fingers) return null;
  const layer = layout?.layers[index];
  return (
    <figure className="setup-preview">
      <div inert>
        <NewBoardKeyboard
          board={{ keys: applyDisplayRotation(board.keys, board.display), hands: board.hands, fingers: board.fingers, rows: [] }}
          display={board.display} mode="preview" layout={layout} layer={index}
          homeRow={null} mapped={null} placed={NONE} onPickRow={() => {}}
        />
      </div>
      <figcaption>
        {layout && layer ? (
          <>
            <label>Preview layer
              <select value={index} onChange={event => setIndex(Number(event.target.value))}>
                {layout.layers.map((item, i) => <option key={item.id} value={i}>{i + 1} · {item.name}</option>)}
              </select>
            </label>
            <ol className="sr-only" aria-label={layer.name}>
              {layer.bindings.map((_, i) => <li key={i}>Key {i + 1}. {describeKey(layout, index, i)?.headline}</li>)}
            </ol>
          </>
        ) : <span>{board.vendor} · {board.keyCount} keys · {board.firmware.toUpperCase()}</span>}
      </figcaption>
    </figure>
  );
}
