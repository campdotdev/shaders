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

function replaceAliases(root: object, target: object, replacement: object) {
  const copies = new WeakMap<object, object>([[target, replacement]]);

  function visit(node: object): object {
    const cached = copies.get(node);

    if (cached) return cached;

    let next = node;

    for (const key of Object.keys(node)) {
      const child: unknown = Reflect.get(node, key);

      if (child === null || typeof child !== 'object') continue;

      const updated = visit(child);

      if (updated === child) continue;
      if (next === node) next = Array.isArray(node) ? node.slice() : { ...node };
      Reflect.set(next, key, updated);
    }
    copies.set(node, next);

    return next;
  }

  return visit(root);
}

function writeShared(target: object, path: ControlPath, value: unknown) {
  let parent: unknown = target;
  const key = path.at(-1);

  for (const segment of path.slice(0, -1)) {
    if (parent === null || typeof parent !== 'object' || !Object.hasOwn(parent, segment)) {
      throw new Error(`Invalid shared control path "${describePath(path)}".`);
    }
    parent = Reflect.get(parent, segment);
  }

  if (
    key === undefined ||
    parent === null ||
    typeof parent !== 'object' ||
    !Object.hasOwn(parent, key)
  ) {
    throw new Error(`Invalid shared control path "${describePath(path)}".`);
  }
  const current: unknown = Reflect.get(parent, key);

  if ((typeof value !== 'string' && !Number.isFinite(value)) || typeof value !== typeof current) {
    throw new Error(`Expected a matching literal at "${describePath(path)}".`);
  }
  if (Object.is(current, value)) return target;
  const replacement = Array.isArray(parent) ? parent.slice() : { ...parent };

  Reflect.set(replacement, key, value);

  return replaceAliases(target, parent, replacement);
}

export function createControlStore<TParams extends object>(
  initial: TParams,
  { preserveSharing = false } = {},
): ControlStore<TParams> {
  const write = preserveSharing ? writeShared : writeAtPath;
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
      snapshot = write(snapshot, path, value) as TParams;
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
