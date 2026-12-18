import type { SVGProps } from 'react';

export function ResetIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      aria-hidden="true"
      fill="currentColor"
      height="16"
      viewBox="0 0 24 24"
      width="16"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <path d="M12 20H6V18H12V20ZM6 18H4V10H6V18ZM14 10H6V8H14V4H16V6H18V8H20V10H18V12H16V14H14V10Z" />
    </svg>
  );
}
