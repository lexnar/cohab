// Simple stroke icons. Decorative unless a label is passed.
type P = { size?: number; label?: string };
const svg = (size: number, label: string | undefined, children: React.ReactNode, fill = false) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill={fill ? "currentColor" : "none"}
    stroke={fill ? "none" : "currentColor"}
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    role={label ? "img" : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : true}
  >
    {children}
  </svg>
);

export const HomeIcon = ({ size = 24, label }: P) => svg(size, label, <path d="M4 11l8-7 8 7v9H4z" />);
export const HouseIcon = ({ size = 24, label }: P) => svg(size, label, <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 12h10V3M13 8h8" /></>);
export const NotesIcon = ({ size = 24, label }: P) => svg(size, label, <><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 8l9 6 9-6" /></>);
export const TuneIcon = ({ size = 24, label }: P) => svg(size, label, <><path d="M5 20V10M12 20V4M19 20v-7" /><circle cx="5" cy="8" r="2" /><circle cx="12" cy="14" r="2" /><circle cx="19" cy="11" r="2" /></>);
export const CheckIcon = ({ size = 22, label }: P) => svg(size, label, <path d="M5 12.5l4.5 4.5L19 7.5" strokeWidth={3} />);
export const BackIcon = ({ size = 20, label }: P) => svg(size, label, <path d="M15 6l-6 6 6 6" strokeWidth={2.4} />);
export const ChevronIcon = ({ size = 20, label }: P) => svg(size, label, <path d="M9 6l6 6-6 6" strokeWidth={2.4} />);
export const DownIcon = ({ size = 18, label }: P) => svg(size, label, <path d="M6 9l6 6 6-6" strokeWidth={2.4} />);
export const LockIcon = ({ size = 26, label }: P) => svg(size, label, <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>);
export const MailIcon = ({ size = 26, label }: P) => svg(size, label, <><rect x="3" y="6" width="18" height="13" rx="3" /><path d="M3 8l9 7 9-7" /></>);
export const PenIcon = ({ size = 18, label }: P) => svg(size, label, <path d="M4 20l4-1 11-11-3-3L5 16z" />);
export const FlagIcon = ({ size = 14, label, on }: P & { on?: boolean }) =>
  on ? svg(size, label, <path d="M5 3h2v18H5zM7 4h11l-2 4 2 4H7z" />, true) : svg(size, label, <path d="M6 21V4M6 4h12l-2 4 2 4H6" />);
export const WeightIcon = ({ size = 14, label }: P) => svg(size, label, <path d="M12 3v4M6 21h12l-2-12H8z" />);
export const SettingsIcon = ({ size = 22, label }: P) => svg(size, label, <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></>);
export const Logo = ({ size = 26 }: { size?: number }) =>
  svg(size, undefined, <><path d="M3 11l9-7 9 7" stroke="#fff" /><path d="M5 10v10h14V10" stroke="#fff" /><path d="M9.5 15.5c1.5 1.5 3.5 1.5 5 0" stroke="#fff" /></>);
export const PawIcon = ({ size = 24, label }: P) =>
  svg(size, label, <><ellipse cx="12" cy="16" rx="5" ry="4" /><circle cx="6" cy="10" r="2" /><circle cx="10" cy="6" r="2" /><circle cx="14" cy="6" r="2" /><circle cx="18" cy="10" r="2" /></>, true);
export const BillIcon = ({ size = 24, label }: P) => svg(size, label, <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6M9 16h3" /></>);
export const CalendarIcon = ({ size = 24, label }: P) => svg(size, label, <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>);
