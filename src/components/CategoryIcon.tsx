import type { FeedbackCategory } from '../shared/types';

interface Props {
  category: FeedbackCategory;
  className?: string;
}

export function CategoryIcon({ category, className }: Props) {
  const common = {
    width: 16,
    height: 16,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    'aria-hidden': true,
  };

  switch (category) {
    case 'bug':
      return (
        <svg {...common}>
          <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
          <path d="M4 9h16" />
          <path d="M6 13l-2 5" />
          <path d="M18 13l2 5" />
          <path d="M9 13v4" />
          <path d="M15 13v4" />
          <path d="M8 21h8" />
        </svg>
      );
    case 'feature':
      return (
        <svg {...common}>
          <path d="M12 3v2" />
          <path d="M5.5 6.5 7 8" />
          <path d="M18.5 6.5 17 8" />
          <path d="M9 18h6" />
          <path d="M10 22h4" />
          <path d="M12 8a4 4 0 0 0-4 4c0 2 1.5 3 4 5 2.5-2 4-3 4-5a4 4 0 0 0-4-4z" />
        </svg>
      );
    case 'question':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M9.5 9.25a2.75 2.75 0 1 1 5 1.5c0 2-2.5 2-2.5 4" />
          <path d="M12 17h.01" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <path d="M21 14a4 4 0 0 1-4 4H8l-4 4V7a4 4 0 0 1 4-4h9a4 4 0 0 1 4 4z" />
          <path d="M8 10h8" />
          <path d="M8 14h5" />
        </svg>
      );
  }
}