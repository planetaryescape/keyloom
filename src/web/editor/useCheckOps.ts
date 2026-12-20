import type { ChangeOp } from "../../layout/change.ts";
import { useOpsCheck } from "./useCheck.ts";

export function useCheckOps(token: string, layoutRef: string, revisionId: string, ops: readonly ChangeOp[]) {
  return useOpsCheck({ token, layoutRef, revisionId, ops: ops.length === 0 ? null : [...ops], immediate: true });
}
