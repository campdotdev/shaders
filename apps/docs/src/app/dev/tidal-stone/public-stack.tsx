import {
  FractalNoise,
  type FractalNoiseProps,
  LinearGradient,
  PaletteMap,
  Ribbon,
} from '@camp-dev/shaders';

import { paletteOklch } from '@/lib/palette';

const { gray, sky, teal } = paletteOklch;

const stone: FractalNoiseProps = {
  style: 'veins',
  speed: 0,
  angle: -46,
  balance: 0.5,
  detail: 0.16,
  scale: 2.8,
  stretch: 1.05,
  stops: [
    { color: gray[2], position: 0 },
    { color: gray[5], position: 0.14 },
    { color: gray[2], position: 0.18 },
    { color: gray[9], position: 0.23 },
    { color: gray[5], position: 0.29 },
    { color: gray[6], position: 0.33 },
    { color: gray[1], position: 0.46 },
    { color: gray[4], position: 0.68 },
    { color: gray[0], position: 1 },
  ],
};

const mineral = [
  sky[0],
  sky[0],
  sky[0],
  sky[0],
  teal[0],
  teal[1],
  teal[1],
  teal[1],
  teal[1],
  teal[2],
  teal[4],
  teal[7],
  teal[11],
  teal[11],
  teal[11],
  teal[11],
];

interface PublicStackProps {
  view: 'together' | 'stone' | 'wave';
  speed: number;
  width: number;
}

export function PublicStack({ view, speed, width }: PublicStackProps) {
  return (
    <>
      {view === 'wave' ? (
        <LinearGradient stops={[{ color: sky[0] }]} />
      ) : (
        <FractalNoise {...stone} />
      )}
      <Ribbon
        angle={-4}
        colors={[gray[8], gray[8]]}
        curl={0}
        depthContrast={0}
        intro={false}
        speed={view === 'stone' ? 0 : speed}
        strandCount={1}
        strandWidth={view === 'stone' ? 0 : width}
        stripeDrift={0}
        swing={0.35}
        twist={0}
        twistRoll={0}
        wavelength={3.8}
      />
      {view !== 'wave' && <PaletteMap colors={mineral} pixelSize={0.5} />}
    </>
  );
}
