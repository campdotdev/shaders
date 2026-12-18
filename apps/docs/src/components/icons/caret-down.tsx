import type { SVGProps } from 'react';

export function CaretDownIcon(props: SVGProps<SVGSVGElement>) {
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
      <path d="M17 9V11H15V13H13V15H11V13H9V11H7V9H17Z" />
    </svg>
  );
}
