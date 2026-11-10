"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export interface CommunityTab {
  href: string;
  label: string;
  exact?: boolean;
  count?: number;
}

export function CommunityTabs({ tabs, label }: { tabs: CommunityTab[]; label: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
      <ul className="flex min-w-max gap-2">
        {tabs.map((tab) => {
          const active = tab.exact ? pathname === tab.href : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center gap-2 rounded-full px-4 font-semibold transition ${
                  active ? "bg-ink text-paper" : "bg-white text-ink-soft hover:text-ink"
                }`}
              >
                {tab.label}
                {!!tab.count && (
                  <span className="rounded-full bg-stamp px-2 text-xs leading-5 text-paper" data-testid="tab-count">{tab.count}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
