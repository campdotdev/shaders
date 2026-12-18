export const decimalsForStep = (step: number) =>
  step >= 1 ? 0 : Math.min(4, Math.ceil(-Math.log10(step)));
