export interface PaperLensLogoProps {
  className?: string;
}

const logoSrc = `${import.meta.env.BASE_URL}paperlens-logo.png`;

export function PaperLensLogo({ className = 'h-8 w-8 shrink-0' }: PaperLensLogoProps) {
  return (
    <img
      src={logoSrc}
      alt=""
      aria-hidden="true"
      className={`${className} rounded-lg object-contain`}
    />
  );
}
