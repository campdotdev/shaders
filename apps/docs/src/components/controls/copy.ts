import { INDENT, printElement } from '@/lib/print-jsx';

interface CopyConfig {
  componentName: string;
  siblings?: readonly string[];
}

export function formatJsx({ componentName, siblings = [] }: CopyConfig, params: object): string {
  const props = Object.entries(params).filter(([, value]) => value !== undefined);

  return [
    '<ShaderScene>',
    ...siblings.map((sibling) => `${INDENT}${sibling}`),
    printElement(componentName, props, INDENT),
    '</ShaderScene>',
  ].join('\n');
}
