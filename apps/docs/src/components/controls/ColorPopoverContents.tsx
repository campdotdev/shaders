'use client';

import { type ChangeEvent, useEffect, useId, useRef, useState } from 'react';

import { oklchInGamut, oklchToGamut } from '@camp-dev/shaders/color';
import { useDisplayGamut } from '@camp-dev/shaders/gamut';

import { CopyIcon } from '@/components/icons/copy';
import visuallyHiddenStyles from '@/components/visually-hidden/visually-hidden.module.css';
import { COPY_ANNOUNCEMENTS, useClipboardCopy } from '@/lib/use-clipboard-copy';

import { ChannelSlider } from './color/ChannelSlider';
import { formatOklch, type OklchColor, parseToOklch } from './color/oklch';
import styles from './controls.module.css';
import type { PathInput } from './store';
import { usePropValue, useSetProp } from './useControl';

export function ColorPopoverContents({ path, label }: { path: PathInput; label: string }) {
  const stored = usePropValue<string>(path);
  const setProp = useSetProp();
  const colorLabelId = useId();

  const [draft, setDraft] = useState<OklchColor | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const [typedIsInvalid, setTypedIsInvalid] = useState(false);

  const draftRef = useRef(draft);
  const typedRef = useRef(typed);
  const typedIsInvalidRef = useRef(typedIsInvalid);

  useEffect(() => {
    draftRef.current = draft;
    typedRef.current = typed;
    typedIsInvalidRef.current = typedIsInvalid;
  });

  const color = draft ?? parseToOklch(stored);
  const cssColor = formatOklch(color);

  const commit = () => {
    if (draft === null) return;

    setProp(path, formatOklch(draft));
    setDraft(null);
    setTyped(null);
    setTypedIsInvalid(false);
  };

  const commitTyped = () => {
    if (typed === null) return;

    try {
      const parsed = parseToOklch(typed);

      setProp(path, formatOklch(parsed));
      setTyped(null);
      setTypedIsInvalid(false);
    } catch {
      setTypedIsInvalid(true);
    }
  };

  const handleTyping = (event: ChangeEvent<HTMLInputElement>) => {
    setTyped(event.target.value);
    setTypedIsInvalid(false);
  };

  useEffect(() => {
    return () => {
      if (draftRef.current !== null) {
        setProp(path, formatOklch(draftRef.current));
      } else if (typedRef.current !== null && !typedIsInvalidRef.current) {
        try {
          setProp(path, formatOklch(parseToOklch(typedRef.current)));
        } catch {}
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <GamutPreview color={color} />
      <ChannelSlider channel="lightness" color={color} onCommit={commit} onPreview={setDraft} />
      <ChannelSlider channel="chroma" color={color} onCommit={commit} onPreview={setDraft} />
      <ChannelSlider channel="hue" color={color} onCommit={commit} onPreview={setDraft} />
      <div className={styles.pickerField}>
        <span className={styles.pickerLabel} id={colorLabelId}>
          Color
        </span>
        <div className={styles.pickerRow}>
          <input
            aria-invalid={typedIsInvalid}
            aria-label={`${label} value`}
            className={`${styles.textBox} ${styles.colorTextInput}`}
            onBlur={commitTyped}
            onChange={handleTyping}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commitTyped();
            }}
            spellCheck={false}
            value={typed ?? cssColor}
          />
          <CopyButton label={label} text={cssColor} />
        </div>
      </div>
    </>
  );
}

function CopyButton({ label, text }: { label: string; text: string }) {
  const { status, copy } = useClipboardCopy();

  return (
    <>
      <button
        aria-label={`Copy ${label}`}
        className={styles.copyButton}
        data-copied={status === 'copied' || undefined}
        onClick={() => copy(text)}
        title="Copy"
        type="button"
      >
        <CopyIcon />
      </button>
      <span aria-live="polite" className={visuallyHiddenStyles.srOnly}>
        {COPY_ANNOUNCEMENTS[status]}
      </span>
    </>
  );
}

function GamutPreview({ color }: { color: OklchColor }) {
  const displayGamut = useDisplayGamut('auto');
  const { lightness, chroma, hue } = color;
  const exact = formatOklch(color);

  if (oklchInGamut(lightness, chroma, hue, 'srgb')) {
    return (
      <div className={styles.gamutPreview}>
        <span className={styles.gamutSwatch} style={{ background: exact }} />
      </div>
    );
  }

  const [, fallbackChroma] = oklchToGamut(lightness, chroma, hue, 'srgb');
  const fallback = formatOklch({ chroma: fallbackChroma, hue, lightness });
  const withinP3 = oklchInGamut(lightness, chroma, hue, 'p3');

  return (
    <div className={`${styles.gamutPreview} ${styles.gamutPreviewSplit}`}>
      {withinP3 && displayGamut === 'p3' ? (
        <span className={styles.gamutSwatch} style={{ background: exact }}>
          <span className={styles.gamutLabel}>P3</span>
        </span>
      ) : (
        <span className={`${styles.gamutSwatch} ${styles.gamutEmpty}`}>
          {withinP3 ? 'Needs a P3 display' : 'No display support'}
        </span>
      )}
      <span className={styles.gamutSwatch} style={{ background: fallback }}>
        <span className={styles.gamutLabel}>Fallback</span>
      </span>
    </div>
  );
}
