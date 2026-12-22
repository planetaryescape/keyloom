import { useLayoutEffect, useRef, useState } from "react";

const PAGE = 6;

export function useChoicePage<T>(items: readonly T[], paged = true) {
  const [limit, setLimit] = useState(paged ? PAGE : Infinity);
  const nextRow = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (limit > PAGE) nextRow.current?.focus();
  }, [limit]);

  return {
    visible: items.slice(0, limit),
    rowRef: (i: number) => i === limit - PAGE ? nextRow : undefined,
    more: items.length > limit && <button type="button" className="local-pair" onClick={() => setLimit(limit + PAGE)}>
      Show {Math.min(PAGE, items.length - limit)} more
    </button>,
  };
}
