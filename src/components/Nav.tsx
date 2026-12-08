"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./Icons";
import { SyncPill } from "./SyncPill";

const LINKS: [string, string, IconName][] = [
  ["/", "Dashboard", "dashboard"],
  ["/trades", "Trades", "trades"],
  ["/analytics", "Analytics", "analytics"],
  ["/review", "Review", "review"],
  ["/settings", "Settings", "settings"],
];

export default function Nav() {
  const path = usePathname();
  const onForm = path === "/trades/new" || /^\/trades\/[0-9a-f-]{36}$/.test(path);
  return (
    <>
      <nav className="nav" aria-label="Main navigation">
        <Link className="brandRow" href="/">
          <span className="logo" aria-hidden="true">
            TM
          </span>
          <span className="brandName">TradeMetrics</span>
        </Link>
        <div className="navLinks">
          {LINKS.map(([href, name, icon]) => (
            <Link
              key={href}
              href={href}
              aria-current={(href === "/" ? path === "/" : path.startsWith(href)) ? "page" : undefined}
            >
              <Icon name={icon} />
              <span>{name}</span>
            </Link>
          ))}
        </div>
        <div className="railFoot">
          <SyncPill />
        </div>
      </nav>
      {!onForm && (
        <Link className="fab" href="/trades/new" aria-label="Add trade">
          <Icon name="plus" /> <span className="fabText">Add trade</span>
        </Link>
      )}
    </>
  );
}
