export interface PositionedStop {
  color: string;
  position: number;
}

export const newStopIndex = (stops: readonly PositionedStop[]): number =>
  Math.max(stops.length - 1, 0);

export const createStop = (stops: readonly PositionedStop[]): PositionedStop => {
  const last = stops[stops.length - 1];
  const preceding = stops[stops.length - 2];

  return {
    color: (preceding ?? last)?.color ?? 'oklch(0.6 0 0)',
    position: ((preceding?.position ?? 0) + (last?.position ?? 1)) / 2,
  };
};
