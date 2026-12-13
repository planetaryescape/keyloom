import { ArrowLeftRight, ArrowRight, Copy } from "lucide-react";
import { motion } from "motion/react";
import { useImperativeHandle, type Ref } from "react";
import { createPortal } from "react-dom";
import type { KeyDescription } from "../../layout/describe.ts";
import { Cap } from "./Cap.tsx";
import { useKeyDrag } from "./useKeyDrag.ts";

export type TransferHandle = Pick<ReturnType<typeof useKeyDrag>, "onPointerDown" | "wasDrag">;
type Face = Pick<KeyDescription, "kind" | "headline"> & { legend: Pick<KeyDescription["legend"], "tap" | "hold" | "double" | "tapHold" | "short"> };

interface Props {
  ref: Ref<TransferHandle>;
  scope: string;
  enabled: boolean;
  face: (position: number) => Face | null;
  onDrop: (from: number, to: number, copy: boolean) => void;
}

function Sample({ face }: { face: Face }) {
  return <Cap as="span" unit={44} width={1} tone={face.kind} legend={face.legend} style={{ width: 44, height: 44 }} />;
}

export function KeyTransfer({ ref, scope, enabled, face, onDrop }: Props) {
  const { drag, x, y, onPointerDown, wasDrag } = useKeyDrag({ scope, enabled, onDrop });
  useImperativeHandle(ref, () => ({ onPointerDown, wasDrag }));
  if (drag === null) return null;
  const source = face(drag.from);
  if (source === null) return null;
  const target = drag.over === null ? null : face(drag.over);
  const verb = drag.copy ? "Copy" : "Swap";
  const Direction = drag.copy ? (target === null ? Copy : ArrowRight) : ArrowLeftRight;
  const label = target === null ? "Move to another key" : `${verb} key ${drag.from + 1} (${source.headline}) ${drag.copy ? "to" : "with"} key ${(drag.over ?? 0) + 1} (${target.headline})`;
  return createPortal(
    <motion.div className="key-ghost" role="status" aria-atomic="true" style={{ x, y }}>
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="transfer-pair">
        <Sample face={source} />
        <span className="transfer-verb">
          <Direction size={17} />
          {verb}
        </span>
        {target === null ? <span className="transfer-slot" /> : <Sample face={target} />}
      </div>
    </motion.div>,
    document.body,
  );
}
