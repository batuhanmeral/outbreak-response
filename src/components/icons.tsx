const PATHS = {
  play: "M4 2.5l9 5.5-9 5.5z",
  pause: "M4 3h3v10H4zM9 3h3v10H9z",
  forward: "M3 3l6.5 5L3 13zM11 3h2v10h-2z",
  back: "M13 3L6.5 8l6.5 5zM3 3h2v10H3z",
  restart: "M8 3L3 8l5 5zM13 3L8 8l5 5z",
  end: "M3 3l5 5-5 5zM8 3l5 5-5 5z",
  sun: "M8 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM7.250 .5h1.5v2.5h-1.5zM7.250 13h1.5v2.5h-1.5zM.5 7.250h2.5v1.5H.5zM13 7.250h2.5v1.5H13zM2.2 3.260l1.060-1.060 1.770 1.770-1.060 1.060zM10.970 12.030l1.060-1.060 1.770 1.770-1.060 1.060zM12.740 2.2l1.060 1.060-1.770 1.770-1.060-1.060zM3.970 10.970l1.060 1.060-1.770 1.770-1.060-1.060z",
  moon: "M6.5 1.5a6.750 6.750 0 1 0 8 8.5A5.750 5.750 0 0 1 6.5 1.5z",
  cross: "M4.200 3.100L8 6.900l3.800-3.800 1.100 1.100L9.100 8l3.800 3.800-1.100 1.100L8 9.100l-3.800 3.800-1.100-1.100L6.900 8 3.100 4.200z",
} as const;

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg viewBox="0 0 16 16" width={16} height={16} fill="currentColor" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}
