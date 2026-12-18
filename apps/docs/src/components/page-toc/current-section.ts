const READING_LINE_PX = 200;

const BOTTOM_TOLERANCE_PX = 1;

interface SectionMeasurements {
  tops: number[];
  chosenIndex: number;
  viewportHeight: number;
  scrollTop: number;
  scrollHeight: number;
}

interface CurrentSection {
  index: number;
  held: boolean;
}

export function pickCurrentSection({
  tops,
  chosenIndex,
  viewportHeight,
  scrollTop,
  scrollHeight,
}: SectionMeasurements): CurrentSection {
  const chosenTop = tops[chosenIndex];

  if (chosenTop !== undefined && chosenTop >= 0 && chosenTop <= viewportHeight) {
    return { index: chosenIndex, held: true };
  }

  const scrolls = scrollHeight > viewportHeight + BOTTOM_TOLERANCE_PX;
  const atBottom = scrolls && viewportHeight + scrollTop >= scrollHeight - BOTTOM_TOLERANCE_PX;

  if (atBottom) return { index: tops.length - 1, held: false };

  for (let candidate = tops.length - 1; candidate >= 0; candidate -= 1) {
    if ((tops[candidate] ?? Infinity) <= READING_LINE_PX) return { index: candidate, held: false };
  }

  return { index: 0, held: false };
}
