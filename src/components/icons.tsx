import type { SVGProps } from 'react';

type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & { size?: number };

function baseProps({ size = 20, ...props }: IconProps) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    focusable: false,
    ...props,
  };
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M4.5 12h15" />
      <path d="m13.5 6 6 6-6 6" />
    </svg>
  );
}

export function ArrowLeftIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M19.5 12h-15" />
      <path d="m10.5 6-6 6 6 6" />
    </svg>
  );
}

export function ArrowDownIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M12 4.5v15" />
      <path d="m6 13.5 6 6 6-6" />
    </svg>
  );
}

export function ArrowUpIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M12 19.5v-15" />
      <path d="m6 10.5 6-6 6 6" />
    </svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

export function PlayIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)} fill="currentColor" stroke="none">
      <path d="M8.4 5.6c0-.8.9-1.3 1.6-.9l9 6.4c.6.4.6 1.3 0 1.7l-9 6.4c-.7.5-1.6 0-1.6-.8V5.6Z" />
    </svg>
  );
}

export function PauseIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)} fill="currentColor" stroke="none">
      <rect x="6.4" y="5.2" width="3.9" height="13.6" rx="1.1" />
      <rect x="13.7" y="5.2" width="3.9" height="13.6" rx="1.1" />
    </svg>
  );
}

export function RewindTenIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M17.3 18.3A8.2 8.2 0 1 0 6.7 18.3" />
      <path d="M3.5 15.1l3.1 3.4 3.7-2.3" />
      <text
        x="12"
        y="15.7"
        textAnchor="middle"
        fontSize="8"
        fontWeight="650"
        fontFamily="'Hanken Grotesk Variable', 'Hanken Grotesk', sans-serif"
        fill="currentColor"
        stroke="none"
      >
        10
      </text>
    </svg>
  );
}

export function ForwardTenIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M6.7 18.3A8.2 8.2 0 1 1 17.3 18.3" />
      <path d="M20.5 15.1l-3.1 3.4-3.7-2.3" />
      <text
        x="12"
        y="15.7"
        textAnchor="middle"
        fontSize="8"
        fontWeight="650"
        fontFamily="'Hanken Grotesk Variable', 'Hanken Grotesk', sans-serif"
        fill="currentColor"
        stroke="none"
      >
        10
      </text>
    </svg>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="m6 9.5 6 6 6-6" />
    </svg>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="m5 12.5 4.4 4.4L19 7.3" />
    </svg>
  );
}

export function ContentsIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M4.5 7.5h15M4.5 12h15M4.5 16.5h9.5" />
    </svg>
  );
}

export function PenIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M4.5 19.5 5.4 15 16.2 4.2a1.9 1.9 0 0 1 2.7 0l.9.9a1.9 1.9 0 0 1 0 2.7L9 18.6l-4.5.9Z" />
      <path d="m14.4 6 3.6 3.6" />
    </svg>
  );
}

export function TrashIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M4.5 7h15M9.5 7V4.8h5V7M6.6 7l.9 12.2h9l.9-12.2" />
      <path d="M10.2 10.5v5.3M13.8 10.5v5.3" />
    </svg>
  );
}

export function HeartSealIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M12 19.8S4.7 15.6 4.7 9.9A4.1 4.1 0 0 1 12 7.3a4.1 4.1 0 0 1 7.3 2.6c0 5.7-7.3 9.9-7.3 9.9Z" />
    </svg>
  );
}

export function SoundOnIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M4.5 9.7h3l4-3.2v11l-4-3.2h-3z" />
      <path d="M14.8 9.3a3.9 3.9 0 0 1 0 5.4" />
      <path d="M17.4 6.9a7.4 7.4 0 0 1 0 10.2" />
    </svg>
  );
}

export function MusicOnIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M9.5 17.4V6.3l8.2-1.7v10.8" />
      <ellipse cx="7.3" cy="17.4" rx="2.4" ry="1.9" />
      <ellipse cx="15.5" cy="15.6" rx="2.4" ry="1.9" />
    </svg>
  );
}

export function MusicOffIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M9.5 17.4V6.3l8.2-1.7v10.8" />
      <ellipse cx="7.3" cy="17.4" rx="2.4" ry="1.9" />
      <ellipse cx="15.5" cy="15.6" rx="2.4" ry="1.9" />
      <path d="m4.2 4.2 15.6 15.6" />
    </svg>
  );
}

export function SoundOffIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M4.5 9.7h3l4-3.2v11l-4-3.2h-3z" />
      <path d="m15.1 9.6 4.1 4.8M19.2 9.6l-4.1 4.8" />
    </svg>
  );
}

/** A small four-point star used sparingly beside stamps. */
export function StarMarkIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)} fill="currentColor" stroke="none">
      <path d="M12 2.8c.5 5.1 3.6 8.3 8.7 9.2-5.1.9-8.2 4.1-8.7 9.2-.5-5.1-3.6-8.3-8.7-9.2 5.1-.9 8.2-4.1 8.7-9.2Z" />
    </svg>
  );
}
