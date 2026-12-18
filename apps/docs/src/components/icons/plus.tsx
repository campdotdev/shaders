import type { SVGProps } from 'react';

export function PlusIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      aria-hidden="true"
      fill="currentColor"
      height="16"
      viewBox="0 0 16 16"
      width="16"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <path d="M8.67 7.33H13.33V8.67H8.67V13.33H7.33V8.67H2.67V7.33H7.33V2.67H8.67V7.33Z" />
    </svg>
  );
}
