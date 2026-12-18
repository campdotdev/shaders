'use client';

import { Select } from '@base-ui/react/select';

import { ChevronDownIcon } from '@/components/icons/chevron-down';
import popupStyles from '@/components/popup/popup.module.css';

import styles from './controls.module.css';
import type { PathInput } from './store';
import { usePropValue, useSetProp } from './useControl';

export interface SelectOption {
  label: string;
  value: string;
}

interface SelectInputOption {
  label: string;
  value: string | boolean;
}

interface SelectInputProps {
  path: PathInput;
  label: string;
  options: readonly SelectInputOption[];
}

export function SelectInput({ path, label, options }: SelectInputProps) {
  const value = usePropValue<string | boolean>(path);
  const setProp = useSetProp();
  const choices = options.map((option) => ({ ...option, value: String(option.value) }));

  return (
    <SelectField
      label={label}
      onValueChange={(next) =>
        setProp(path, options.find((option) => String(option.value) === next)?.value ?? next)
      }
      options={choices}
      value={String(value)}
    />
  );
}

interface SelectFieldProps {
  label: string;
  options: readonly SelectOption[];
  value: string;
  onValueChange: (value: string) => void;
}

export function SelectField({ label, options, value, onValueChange }: SelectFieldProps) {
  return (
    <Select.Root
      items={options}
      onValueChange={(next) => {
        if (next !== null) onValueChange(next);
      }}
      value={value}
    >
      <div className={styles.field}>
        <Select.Label className={styles.fieldLabel}>{label}</Select.Label>
        <Select.Trigger className={`${styles.textBox} ${styles.selectTrigger}`}>
          <Select.Value className={styles.selectValue} />
          <Select.Icon className={styles.selectIcon}>
            <ChevronDownIcon />
          </Select.Icon>
        </Select.Trigger>
      </div>
      <Select.Portal>
        <Select.Positioner sideOffset={4}>
          <Select.Popup className={`${popupStyles.popup} ${styles.selectPopup}`}>
            <Select.List>
              {options.map(({ label: optionLabel, value: optionValue }) => (
                <Select.Item className={styles.selectItem} key={optionValue} value={optionValue}>
                  <Select.ItemText>{optionLabel}</Select.ItemText>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
