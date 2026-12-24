export interface PaperLensLogoProps {
  className?: string;
}

export function PaperLensLogo({ className = 'h-8 w-8 shrink-0' }: PaperLensLogoProps) {
  return (
    <svg className={className} viewBox="0 0 112 112" aria-hidden="true">
      <path
        d="M44 17h44q3 0 3 3v61q0 3-3 3H44Z"
        fill="rgb(239 227 200)"
        stroke="rgb(110 68 36)"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path
        d="M24 34q-.5-3 2.5-3.5L69 24q3-.5 3.5 2.5L80 86q.5 3-2.5 3.5L35 96q-3 .5-3.5-2.5Z"
        fill="rgb(243 232 206)"
        stroke="rgb(110 68 36)"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path
        d="M34 24q0-3 3-3h43q3 0 3 3v63q0 3-3 3H37q-3 0-3-3Z"
        fill="rgb(245 236 214)"
        stroke="rgb(110 68 36)"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path
        d="M39 30q0-3 3-3h29l10 10v54q0 3-3 3H42q-3 0-3-3Z"
        fill="rgb(250 246 238)"
        stroke="rgb(110 68 36)"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path
        d="M71 27v8q0 2 2 2h8"
        fill="rgb(239 227 200)"
        stroke="rgb(110 68 36)"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <rect x="40" y="57" width="41" height="9" rx="2.5" fill="rgb(244 197 83)" />
      <rect x="40" y="62.5" width="41" height="3.5" rx="1.5" fill="rgb(227 170 50)" />
      <path
        d="m40.5 66 7 7-6 6-7-7Z"
        fill="rgb(184 132 86)"
        stroke="rgb(30 63 53)"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <path
        d="m34.5 72 7 7-17 17q-5.5 5.5-11 0t0-11Z"
        fill="rgb(35 78 66)"
        stroke="rgb(22 50 42)"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M17.5 88 L33 72.5"
        fill="none"
        stroke="rgb(77 128 113)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <ellipse cx="58" cy="54" rx="22" ry="22" fill="rgb(35 78 66)" stroke="rgb(22 50 42)" strokeWidth="3" />
      <ellipse cx="58" cy="54" rx="17" ry="17" fill="rgb(252 249 242)" stroke="rgb(22 50 42)" strokeWidth="2.5" />
      <rect x="45" y="57" width="26" height="7.5" rx="2" fill="rgb(244 197 83)" />
      <rect x="46" y="61.2" width="24" height="3.2" rx="1.2" fill="rgb(227 170 50)" />
      <path
        d="M45.5 45.5A13.5 13.5 0 0 1 55 40"
        fill="none"
        stroke="rgb(255 255 255)"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <ellipse cx="58" cy="54" rx="9.2" ry="9.2" fill="none" stroke="rgb(35 78 66)" strokeWidth="2.6" />
      <path d="M58 41 L58 47.5" fill="none" stroke="rgb(35 78 66)" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M58 60.5 L58 67" fill="none" stroke="rgb(35 78 66)" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M45 54 L51.5 54" fill="none" stroke="rgb(35 78 66)" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M64.5 54 L71 54" fill="none" stroke="rgb(35 78 66)" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M58 49q.6 4.4 5 5-4.4.6-5 5-.6-4.4-5-5 4.4-.6 5-5" fill="rgb(35 78 66)" />
      <path d="M63.5 46q.3 2.2 2.5 2.5-2.2.3-2.5 2.5-.3-2.2-2.5-2.5 2.2-.3 2.5-2.5" fill="rgb(35 78 66)" />
    </svg>
  );
}
