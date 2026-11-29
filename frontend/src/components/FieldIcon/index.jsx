const drawing = {
  arrow: <><path d="M4 12h15m-6-6 6 6-6 6" /></>,
  diagonal: <><path d="M5.5 18.5 18 6M8 6h10v10" /></>,
  search: <><circle cx="10.4" cy="10.4" r="6.1" /><path d="m15 15 5 5" /></>,
  chevron: <path d="m9 5 7 7-7 7" />,
  play: <path d="m9 5 10 7-10 7z" />,
  pause: <><path d="M8 5v14m8-14v14" /></>,
  replay: <><path d="M4 11a8 8 0 1 1 1 5M4 5v6h6" /></>,
  bell: <><path d="M6.5 10a5.5 5.5 0 0 1 11 0c0 4.2 1 5.1 2 6.5H4.5c1-1.4 2-2.3 2-6.5ZM10 20h4" /></>,
  worker: <><path d="m3 18 9-13 9 13M7 13.4h10M7 18l5-7 5 7M3 21h18" /></>,
  contractor: <><path d="M3 20h18M5 20V7l7-3v16m0-11 7-2v13M8 9v2m0 2v2m7-4v2" /></>,
};
export default function FieldIcon({ name, size = 20, className }) {
  return <svg aria-hidden="true" focusable="false" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" className={className}>{drawing[name]}</svg>;
}
