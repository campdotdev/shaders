const PACKAGE_NAME = '@camp-dev/shaders';

export function deriveUsageImport(snippet: string): string {
  const names = new Set<string>();

  for (const match of snippet.matchAll(/<([A-Z][A-Za-z0-9]*)/g)) {
    const name = match[1];

    if (name !== undefined) names.add(name);
  }

  const sorted = [...names].sort();

  return `import { ${sorted.join(', ')} } from '${PACKAGE_NAME}'`;
}
