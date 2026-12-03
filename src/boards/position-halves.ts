export function positionHalves(count: number) {
  const middle = Math.floor(count / 2);
  return {
    left: Array.from({ length: middle }, (_, position) => position),
    right: Array.from({ length: count - middle }, (_, position) => middle + position),
  };
}
