'use client';

import { type ReactNode, useId } from 'react';

import { Collapsible } from '@base-ui/react/collapsible';

import { CaretDownIcon } from '@/components/icons/caret-down';
import { CaretRightIcon } from '@/components/icons/caret-right';
import { MinusIcon } from '@/components/icons/minus';
import { PlusIcon } from '@/components/icons/plus';

import { ListRowProvider, PathPrefixProvider, useControlStore, useListRowTrail } from './context';
import styles from './controls.module.css';
import { normalizePath, type PathInput } from './store';
import { usePropValue, useResolvedPath, useSetProp } from './useControl';

interface ListInputProps<TItem> {
  path: PathInput;
  label: string;
  min: number;
  max: number;
  createItem: (items: readonly TItem[]) => TItem;
  insertIndex?: (items: readonly TItem[]) => number;
  itemLabel?: string;
  collapsible?: boolean;
  children: (index: number) => ReactNode;
}

export function ListInput<TItem>({
  path,
  label,
  min,
  max,
  createItem,
  insertIndex,
  itemLabel = 'item',
  collapsible = false,
  children,
}: ListInputProps<TItem>) {
  const store = useControlStore();
  const setProp = useSetProp();
  const resolvedPath = useResolvedPath(path);
  const segments = normalizePath(path);
  const ancestorTrail = useListRowTrail();
  const headingId = useId();

  const count = usePropValue<number>([...segments, 'length']);

  const readItems = (): TItem[] =>
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    store.getAtPath(resolvedPath) as TItem[];

  const removeAt = (index: number) => {
    const items = readItems();

    setProp(
      path,
      items.filter((_unused, itemIndex) => itemIndex !== index),
    );
  };

  const add = () => {
    const items = readItems();
    const next = [...items];

    next.splice(insertIndex?.(items) ?? items.length, 0, createItem(items));
    setProp(path, next);
  };

  const qualifier = ancestorTrail.length > 0 ? ancestorTrail.join(' > ') : label;

  const addLabel = `Add ${itemLabel}`;
  const addAriaLabel = `${addLabel} to ${qualifier}`;

  const fixedSize = min === max;

  return (
    <div aria-labelledby={headingId} className={styles.section} role="group">
      <div className={styles.sectionHeader}>
        <p className={`${styles.sectionTitle} ${styles.listTitle}`} id={headingId}>
          {label}
        </p>
        {!fixedSize && (
          <button
            aria-label={addAriaLabel}
            className={styles.iconButton}
            disabled={count >= max}
            onClick={add}
            title={addLabel}
            type="button"
          >
            <PlusIcon />
          </button>
        )}
      </div>
      <ul className={collapsible ? `${styles.list} ${styles.listCollapsible}` : styles.list}>
        {Array.from({ length: count }, (_unused, index) => {
          const ownLabel = `${itemLabel} ${index + 1}`;
          const removeLabel = `Remove ${ownLabel}`;
          const removeAriaLabel = `${removeLabel} from ${qualifier}`;
          const removeButton = !fixedSize && (
            <button
              aria-label={removeAriaLabel}
              className={styles.iconButton}
              disabled={count <= min}
              onClick={() => removeAt(index)}
              title={removeLabel}
              type="button"
            >
              <MinusIcon />
            </button>
          );
          const contents = (
            <PathPrefixProvider segments={[...segments, index]}>
              <ListRowProvider trail={[...ancestorTrail, ownLabel]}>
                {children(index)}
              </ListRowProvider>
            </PathPrefixProvider>
          );

          if (collapsible) {
            return (
              <li className={styles.listRow} data-list-row="" key={index}>
                <Collapsible.Root className={styles.disclosure}>
                  <div className={styles.disclosureHeader}>
                    <Collapsible.Trigger className={styles.disclosureTrigger}>
                      <CaretRightIcon
                        className={styles.disclosureClosedIcon}
                        height="16"
                        width="16"
                      />
                      <CaretDownIcon className={styles.disclosureOpenIcon} />
                      <span className={styles.rowLabel}>{ownLabel}</span>
                    </Collapsible.Trigger>
                    {removeButton}
                  </div>
                  <Collapsible.Panel className={styles.disclosurePanel}>
                    <div className={styles.disclosureContents}>{contents}</div>
                  </Collapsible.Panel>
                </Collapsible.Root>
              </li>
            );
          }

          return (
            <li className={styles.listRow} data-list-row="" key={index}>
              <span className={styles.rowLabel}>{ownLabel}</span>
              {contents}
              {removeButton}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
