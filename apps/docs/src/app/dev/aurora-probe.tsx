import styles from './aurora-probe.module.css';

interface HeaderProps<View extends string> {
  title: string;
  views: ReadonlyArray<readonly [View, string]>;
  view: View;
  onView: (view: View) => void;
  paused: boolean;
  onTogglePlayback: () => void;
}

export function ProbeHeader<View extends string>({
  title,
  views,
  view,
  onView,
  paused,
  onTogglePlayback,
}: HeaderProps<View>) {
  return (
    <div className={styles.header}>
      <h1>{title}</h1>
      <div aria-label="View" className={styles.views} role="group">
        {views.map(([key, label]) => (
          <button aria-pressed={view === key} key={key} onClick={() => onView(key)} type="button">
            {label}
          </button>
        ))}
      </div>
      <button className={styles.playback} onClick={onTogglePlayback} type="button">
        {paused ? 'Resume' : 'Pause'}
      </button>
    </div>
  );
}

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}

export function Slider({ label, value, min, max, step, onChange }: SliderProps) {
  const decimals = String(step).split('.')[1]?.length ?? 0;

  return (
    <label>
      {label}
      <span aria-hidden="true">{value.toFixed(decimals)}</span>
      <input
        max={max}
        min={min}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
        step={step}
        type="range"
        value={value}
      />
    </label>
  );
}

interface TuningProps<Key extends string> {
  controls: ReadonlyArray<Omit<SliderProps, 'value' | 'onChange'> & { key: Key }>;
  initial: Record<Key, number>;
  value: Record<Key, number>;
  onChange: (value: Record<Key, number>) => void;
}

export function TuningPanel<Key extends string>({
  controls,
  initial,
  value,
  onChange,
}: TuningProps<Key>) {
  return (
    <details className={styles.tuning}>
      <summary>Tuning (dev)</summary>
      <div className={styles.controls}>
        {controls.map(({ key, ...control }) => (
          <Slider
            {...control}
            key={key}
            onChange={(next) => onChange({ ...value, [key]: next })}
            value={value[key]}
          />
        ))}
      </div>
      <button onClick={() => onChange(initial)} type="button">
        Reset tuning
      </button>
    </details>
  );
}
