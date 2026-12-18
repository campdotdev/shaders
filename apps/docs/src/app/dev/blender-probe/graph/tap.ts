export interface TapPath {
  groupPath: string[];
  node: string;
  output: string;
}

export function parseTap(path: string): TapPath {
  const parts = path.split('/');
  const target = parts.pop() ?? '';
  const [node, output] = target.split(':');

  if (node === undefined || output === undefined || node === '' || output === '') {
    throw new Error(`Tap "${path}" needs the form Group/Node:Output`);
  }

  return { groupPath: parts, node, output };
}

export function tapSlug(path: string): string {
  return path
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
}
