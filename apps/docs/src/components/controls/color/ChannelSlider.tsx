'use client';

import { useEffect, useRef } from 'react';

import { Slider } from '@base-ui/react/slider';
import {
  linearChannelToSrgb,
  linearSrgbToLinearDisplayP3,
  oklchInGamut,
  oklchToLinearSrgb,
} from '@camp-dev/shaders/color';

import styles from '../controls.module.css';
import { MAX_CHROMA, type OklchColor } from './oklch';

type Channel = 'chroma' | 'hue' | 'lightness';

const CHANNELS: Record<Channel, { label: string; max: number; step: number }> = {
  chroma: { label: 'Chroma', max: MAX_CHROMA, step: 0.005 },
  hue: { label: 'Hue', max: 360, step: 1 },
  lightness: { label: 'Lightness', max: 1, step: 0.01 },
};

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

const toByte = (linearChannel: number) =>
  Math.round(clamp01(linearChannelToSrgb(linearChannel)) * 255);

let wideCanvasSupport: boolean | undefined;

function supportsWideCanvas(): boolean {
  if (wideCanvasSupport === undefined) {
    try {
      const probe = document.createElement('canvas').getContext('2d', {
        colorSpace: 'display-p3',
      });

      wideCanvasSupport = probe?.getContextAttributes().colorSpace === 'display-p3';
    } catch {
      wideCanvasSupport = false;
    }
  }

  return wideCanvasSupport;
}

function paintTrack(canvas: HTMLCanvasElement, channel: Channel, color: OklchColor) {
  const wide = supportsWideCanvas();
  const colorSpace: PredefinedColorSpace = wide ? 'display-p3' : 'srgb';
  const scale = window.devicePixelRatio > 0 ? window.devicePixelRatio : 1;
  const width = Math.max(1, Math.round(canvas.clientWidth * scale));
  const height = Math.max(1, Math.round(canvas.clientHeight * scale));

  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext('2d', { colorSpace });

  if (context === null) return;

  const pixels = new Uint8ClampedArray(width * height * 4);
  const { max } = CHANNELS[channel];

  for (let column = 0; column < width; column += 1) {
    const swept = { ...color, [channel]: (column / (width - 1)) * max };
    const { lightness, chroma, hue } = swept;

    if (!oklchInGamut(lightness, chroma, hue, 'p3')) continue;

    const [red, green, blue] = oklchToLinearSrgb(lightness, chroma, hue);
    const channels = wide
      ? linearSrgbToLinearDisplayP3(red, green, blue)
      : ([red, green, blue] as const);
    const redByte = toByte(channels[0]);
    const greenByte = toByte(channels[1]);
    const blueByte = toByte(channels[2]);

    for (let row = 0; row < height; row += 1) {
      const offset = (row * width + column) * 4;

      pixels[offset] = redByte;
      pixels[offset + 1] = greenByte;
      pixels[offset + 2] = blueByte;
      pixels[offset + 3] = 255;
    }
  }

  context.putImageData(new ImageData(pixels, width, height, { colorSpace }), 0, 0);
}

export function ChannelSlider({
  channel,
  color,
  onPreview,
  onCommit,
}: {
  channel: Channel;
  color: OklchColor;
  onPreview: (next: OklchColor) => void;
  onCommit: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { label, max, step } = CHANNELS[channel];

  const held: OklchColor = { ...color, [channel]: 0 };
  const { lightness, chroma, hue } = held;

  const heldRef = useRef(held);

  useEffect(() => {
    heldRef.current = held;
  });

  useEffect(() => {
    const canvas = canvasRef.current;

    if (canvas !== null) paintTrack(canvas, channel, { chroma, hue, lightness });
  }, [channel, chroma, hue, lightness]);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (canvas === null || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(() => paintTrack(canvas, channel, heldRef.current));

    observer.observe(canvas);

    return () => observer.disconnect();
  }, [channel]);

  return (
    <Slider.Root
      className={styles.pickerField}
      max={max}
      min={0}
      onValueChange={(next) => onPreview({ ...color, [channel]: next })}
      onValueCommitted={onCommit}
      step={step}
      thumbAlignment="edge"
      value={color[channel]}
    >
      <Slider.Label className={styles.pickerLabel}>{label}</Slider.Label>
      <Slider.Control className={`${styles.sliderControl} ${styles.channelControl}`}>
        <Slider.Track className={styles.sliderTrack}>
          <canvas aria-hidden="true" className={styles.channelCanvas} ref={canvasRef} />
          <Slider.Thumb className={`${styles.sliderThumb} ${styles.channelThumb}`} />
        </Slider.Track>
      </Slider.Control>
    </Slider.Root>
  );
}
