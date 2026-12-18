import type { CrossSectionName } from '@camp-dev/shaders';

import { roundNumber } from '@/lib/print-literal';

const CROSS_SECTION_DIAL: Record<CrossSectionName, number> = {
  prism: 0,
  round: 0.5,
  flat: 1,
};

const isCrossSectionName = (value: unknown): value is CrossSectionName =>
  typeof value === 'string' && Object.hasOwn(CROSS_SECTION_DIAL, value);

export function seedCrossSection(props: Record<string, unknown>): Record<string, unknown> {
  const { crossSection } = props;

  if (!isCrossSectionName(crossSection)) return props;

  return { ...props, crossSection: CROSS_SECTION_DIAL[crossSection] };
}

export function printCrossSection(props: Record<string, unknown>): Record<string, unknown> {
  const { crossSection } = props;

  if (typeof crossSection !== 'number') return props;

  const printed = roundNumber(crossSection);
  const name = Object.keys(CROSS_SECTION_DIAL)
    .filter(isCrossSectionName)
    .find((point) => CROSS_SECTION_DIAL[point] === printed);

  return name === undefined ? props : { ...props, crossSection: name };
}
