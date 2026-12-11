import { Sunset } from "lucide-react";
export function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark">
        <Sunset size={24} />
      </span>
      <div>
        <div className="brand-title">INORI</div>
        <div className="brand-sub">WEATHER SYSTEM</div>
      </div>
    </div>
  );
}
export function PageHeading({
  eyebrow,
  title,
  subtitle,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="pagehead">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="subhead">{subtitle}</p>
      </div>
      {children}
    </header>
  );
}
