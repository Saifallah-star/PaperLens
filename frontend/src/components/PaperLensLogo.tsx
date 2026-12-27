export interface PaperLensLogoProps {
  className?: string;
}

export function PaperLensLogo({ className = 'h-8 w-8 shrink-0' }: PaperLensLogoProps) {
  return (
    <img
      src="/paperlens-logo.png"
      alt=""
      aria-hidden="true"
      className={`${className} rounded-lg object-contain`}
    />
  );
}
