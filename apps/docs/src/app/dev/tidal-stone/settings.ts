import { palette } from '@/lib/palette';

export const tidalDefaults = {
  scale: 1.25,
  waviness: 0.65,
  detail: 0.42,
  amplitude: 0.5,
  opening: 0.025,
  spacing: 6,
  minDiameter: 0.4,
};

export const waveFrequency = 0.85;
export const waveSpeed = 2;
export const tideSpeed = (speed: number) => speed * 0.075;
export const waveWidth = 180;
export const closedWidth = 0.001;

const { sky, teal } = palette;

export const mineral = [sky[0], teal[3], teal[5], teal[9], teal[11]] as const;
