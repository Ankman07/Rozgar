const drawing = {
  profile: <><circle cx="12" cy="8" r="3.3"/><path d="M4 20v-2c0-3.2 3.8-5.5 8-5.5s8 2.3 8 5.5v2Z"/></>,
  jobs: <><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V4h8v3M3 12c5 2.9 13 2.9 18 0M10 13h4v2h-4z"/></>,
  skills: <><path d="m4 17 11-11 3 3L7 20H4zM14 7l3 3M14 18h7M18 14v7"/></>,
  applications: <><path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7m-7 4h5"/></>,
  saved: <><path d="M6 4h12v17l-6-4-6 4zM9 8h6"/></>,
  users: <><circle cx="9" cy="8" r="3"/><path d="M2 20v-2c0-3 3-5 7-5s7 2 7 5v2zM16 5a3 3 0 1 1 0 6m2 3c2 .5 4 2 4 5"/></>,
  approvals: <><rect x="4" y="4" width="16" height="16" rx="2"/><path d="m7.5 12 3 3 6-7"/></>,
  analytics: <><path d="M4 3v17h17M8 16v-4m5 4V7m5 9v-6"/></>,
  complaints: <><path d="M4 4h16v12h-9l-5 4v-4H4zM8 8h8m-8 4h4"/></>,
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
