"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
export default function Nav() {
  const path = usePathname();
  return (
    <>
      <nav aria-label="Main navigation">
        <Link className="brand" href="/">
          TradeMetrics
        </Link>
        <div className="navlinks">
          {(
            [
              ["/", "Dashboard"],
              ["/trades", "Trades"],
              ["/analytics", "Analytics"],
              ["/settings", "Settings"],
            ] as const
          ).map(([href, name]) => (
            <Link
              key={href}
              aria-current={
                (href === "/" ? path === "/" : path.startsWith(href))
                  ? "page"
                  : undefined
              }
              href={href}
            >
              {name}
            </Link>
          ))}
        </div>
      </nav>
      {path !== "/trades/new" && (
        <Link className="fab" href="/trades/new">
          ＋ Add trade
        </Link>
      )}
    </>
  );
}
