import type { ReactNode, SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size = 22): SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
});
const I = (d: ReactNode) =>
  function Icon({ size, ...p }: P) {
    return (
      <svg {...base(size)} {...p} aria-hidden="true">
        {d}
      </svg>
    );
  };

export const IHome = I(<><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M10 21v-6h4v6" /></>);
export const IDumbbell = I(<><path d="M6 7v10M18 7v10M3 9.5v5M21 9.5v5M6 12h12" /></>);
export const IMobility = I(<><circle cx="12" cy="4.5" r="2" /><path d="M12 7v6l-4 7M12 13l4 7M5 10l7-1 7 1" /></>);
export const IChart = I(<><path d="M3 3v18h18" /><path d="m7 15 4-5 3 3 5-7" /></>);
export const IUser = I(<><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>);
export const ICheck = I(<path d="m5 12.5 4.5 4.5L19 7" />);
export const IPlus = I(<path d="M12 5v14M5 12h14" />);
export const IMinus = I(<path d="M5 12h14" />);
export const IX = I(<path d="M6 6l12 12M18 6 6 18" />);
export const IBack = I(<path d="M15 5l-7 7 7 7" />);
export const IChevron = I(<path d="m9 5 7 7-7 7" />);
export const IDown = I(<path d="m6 9 6 6 6-6" />);
export const IUp = I(<path d="m6 15 6-6 6 6" />);
export const IPlay = I(<path d="M7 4.5v15l12-7.5z" fill="currentColor" />);
export const IPause = I(<><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" /><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" /></>);
export const ISkip = I(<><path d="M5 5l9 7-9 7z" fill="currentColor" /><path d="M18 5v14" /></>);
export const ISwap = I(<><path d="M7 4 3 8l4 4" /><path d="M3 8h14" /><path d="m17 20 4-4-4-4" /><path d="M21 16H7" /></>);
export const IInfo = I(<><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></>);
export const ITimer = I(<><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2.5M9 2h6" /></>);
export const IKnee = I(<><path d="M9 2v7c0 2 1 3 3 3.5S15 14 15 16v6" /><circle cx="12" cy="12.5" r="2.5" /></>);
export const IBike = I(<><circle cx="6" cy="16" r="4" /><circle cx="18" cy="16" r="4" /><path d="M6 16l4-8h5l3 8M10 8 8 5H6M15 8l-3 8" /></>);
export const ITrash = I(<><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></>);
export const IEdit = I(<><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></>);
export const IFlame = I(<path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-2 2-5 5-5 8 0 4 3 7 7 7z" />);
export const ITrophy = I(<><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H4v2a4 4 0 0 0 4 4M16 6h4v2a4 4 0 0 1-4 4M12 13v4M8 21h8M9 17h6v4H9z" /></>);
export const IBolt = I(<path d="M13 2 4 14h7l-1 8 9-12h-7z" />);
export const IMoon = I(<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" />);
export const ISearch = I(<><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>);
export const IHeart = I(<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" />);
export const IScale = I(<><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M8 9a4 4 0 0 1 8 0z" /></>);
export const ICalendar = I(<><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></>);
export const IWarn = I(<><path d="M12 3 2 20h20z" /><path d="M12 10v4M12 17v.5" /></>);
export const IList = I(<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />);
export const IDrag = I(<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" />);
export const IDots = I(<path d="M5 12h.01M12 12h.01M19 12h.01" />);
export const ILink = I(<><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1" /><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" /></>);
export const IUndo = I(<><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></>);
export const ISun = I(<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>);
