import { isRecord } from '@/lib/is-record';

const OMITTED_LINE_COLOR = '#ff6f6a';

export function seedLineColors(props: Record<string, unknown>): Record<string, unknown> {
  const { lines } = props;

  if (!Array.isArray(lines)) return props;

  return {
    ...props,
    lines: lines.map((line: unknown) => {
      if (!isRecord(line) || Array.isArray(line.color)) return line;

      return {
        ...line,
        color: [typeof line.color === 'string' ? line.color : OMITTED_LINE_COLOR],
      };
    }),
  };
}
