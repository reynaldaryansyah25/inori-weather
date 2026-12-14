import Image from "next/image";

export function Brand() {
  return (
    <div className="brand">
      <Image
        className="brand-logo"
        src="/inori-logo.webp"
        alt="PT Inori Asa Karya"
        width={420}
        height={420}
        loading="eager"
        unoptimized
      />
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
