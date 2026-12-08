"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "خانه" },
  { href: "/contribute", label: "نوشتن" },
  { href: "/guide", label: "راهنما" },
];

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="site-header">
      <div className="container">
        <Link href="/" className="brand">
          <span className="brand-mark" aria-hidden>
            د
          </span>
          <span className="brand-name">زبون دشتی</span>
        </Link>
        <nav className="nav" aria-label="منوی اصلی">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} aria-current={pathname === l.href ? "page" : undefined}>
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
