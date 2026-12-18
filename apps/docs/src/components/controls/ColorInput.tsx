'use client';

import { useRef } from 'react';

import { Popover } from '@base-ui/react/popover';

import popupStyles from '@/components/popup/popup.module.css';
import visuallyHiddenStyles from '@/components/visually-hidden/visually-hidden.module.css';

import { ColorPopoverContents } from './ColorPopoverContents';
import { useListRowTrail } from './context';
import styles from './controls.module.css';
import type { PathInput } from './store';
import { usePropValue } from './useControl';

interface ColorInputProps {
  path: PathInput;
  label: string;
}

export function ColorInput({ path, label }: ColorInputProps) {
  const stored = usePropValue<string>(path);
  const trail = useListRowTrail();
  const inRow = trail.length > 0;

  const name = inRow ? `${label} for ${trail.join(' > ')}` : label;

  const fieldRef = useRef<HTMLDivElement>(null);
  const anchor = () => fieldRef.current?.closest('[data-list-row]') ?? fieldRef.current;

  return (
    <div className={styles.field} ref={fieldRef}>
      {!inRow && <span className={styles.fieldLabel}>{label}</span>}
      <Popover.Root>
        <Popover.Trigger className={styles.swatchTrigger}>
          <span className={visuallyHiddenStyles.srOnly}>{`Edit ${name}`}</span>
          <span aria-hidden="true" className={styles.swatch} style={{ background: stored }} />
          <span className={styles.swatchValue}>{stored}</span>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner align="end" anchor={anchor} sideOffset={4}>
            <Popover.Popup className={`${popupStyles.popup} ${styles.colorPopup}`}>
              <ColorPopoverContents label={name} path={path} />
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
