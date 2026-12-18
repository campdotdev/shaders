import type { CSSProperties, SVGProps } from 'react';

const ROWS = [
  {
    y: 6,
    timing: 'fold',
    deltas: [
      [1, -1],
      [1, 1],
      [1, 3],
      [1, 5],
      [-1, 5],
      [-1, 3],
      [-1, 1],
      [-1, -1],
    ],
  },
  {
    y: 11,
    timing: 'snap',
    deltas: [
      [7, 0],
      [5, 0],
      [3, 0],
      [1, 0],
      [-1, 0],
      [-3, 0],
      [-5, 0],
      [-7, 0],
    ],
  },
  {
    y: 16,
    timing: 'fold',
    deltas: [
      [1, 1],
      [1, -1],
      [1, -3],
      [1, -5],
      [-1, -5],
      [-1, -3],
      [-1, -1],
      [-1, 1],
    ],
  },
] as const;

type SquareStyle = CSSProperties & { '--dx': number; '--dy': number };

export function MenuToggleIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      aria-hidden="true"
      fill="currentColor"
      height="24"
      viewBox="0 0 24 24"
      width="24"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      {ROWS.map((row) =>
        row.deltas.map(([dx, dy], i) => {
          const style: SquareStyle = { '--dx': dx, '--dy': dy };

          return (
            <rect
              data-menu-square={row.timing}
              height="2"
              key={`${row.y}-${i}`}
              style={style}
              width="2"
              x={4 + 2 * i}
              y={row.y}
            />
          );
        }),
      )}
    </svg>
  );
}
