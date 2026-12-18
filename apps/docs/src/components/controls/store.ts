export type PathSegment = string | number;
export type ControlPath = readonly PathSegment[];
export type PathInput = string | ControlPath;

export interface ControlStore<TParams extends object> {
  getSnapshot: () => TParams;
  subscribe: (listener: () => void) => () => void;
  getAtPath: (path: ControlPath) => unknown;
  setAtPath: (path: ControlPath, value: unknown) => void;
  reset: () => void;
  load(params: TParams): void;
}

export function normalizePath(path: PathInput): ControlPath {
  if (typeof path !== 'string') return path;

  return path
    .split('.')
    .filter((segment) => segment.length > 0)
    .map((segment) => (/^\d+$/.test(segment) ? Number(segment) : segment));
}

const describePath = (path: ControlPath) => path.join('.');

function readAtPath(root: unknown, path: ControlPath): unknown {
  let cursor = root;

  for (const segment of path) {
    if (cursor === null || typeof cursor !== 'object') {
      throw new Error(
        `Control path "${describePath(path)}" hit a non-object at "${String(segment)}".`,
      );
    }

    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    cursor = (cursor as Record<PathSegment, unknown>)[segment];
  }

  if (cursor === undefined) {
    throw new Error(`Control path "${describePath(path)}" resolved to undefined.`);
  }

  return cursor;
}

function writeAtPath(target: unknown, path: ControlPath, value: unknown): unknown {
  function write(current: unknown, remaining: ControlPath): unknown {
    const [head, ...rest] = remaining;

    if (head === undefined) return value;

    if (Array.isArray(current)) {
      const index = Number(head);

      if (!Number.isInteger(index)) {
        throw new Error(
          `Control path "${describePath(path)}" hit a non-index array key at "${String(head)}".`,
        );
      }

      const next = [...(current as unknown[])];

      next[index] = write(next[index], rest);

      return next;
    }

    if (current === null || typeof current !== 'object') {
      throw new Error(
        `Control path "${describePath(path)}" hit a non-object at "${String(head)}".`,
      );
    }

    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    const record = current as Record<string, unknown>;

    return { ...record, [String(head)]: write(record[String(head)], rest) };
  }

  return write(target, path);
}

export function createControlStore<TParams extends object>(
  initial: TParams,
): ControlStore<TParams> {
  let pristine = structuredClone(initial);
  const listeners = new Set<() => void>();

  let snapshot: TParams = structuredClone(initial);

  const emit = () => {
    for (const listener of listeners) listener();
  };

  return {
    getSnapshot: () => snapshot,

    subscribe: (listener) => {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },

    getAtPath: (path) => readAtPath(snapshot, path),

    setAtPath: (path, value) => {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
      snapshot = writeAtPath(snapshot, path, value) as TParams;
      emit();
    },

    reset: () => {
      snapshot = structuredClone(pristine);
      emit();
    },

    load: (params) => {
      pristine = structuredClone(params);
      snapshot = structuredClone(params);
      emit();
    },
  };
}
