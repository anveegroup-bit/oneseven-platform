"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Wordmark } from "./ui";

type NavItem = { href: string; label: string };
type NavGroup = { title?: string; items: NavItem[] };

export function Sidebar({
  groups, orgName, userName, role, logoutAction,
}: {
  groups: NavGroup[];
  orgName: string;
  userName: string;
  role: string;
  logoutAction: () => Promise<void>;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) =>
    href === "/capital" ? path === href : path === href || path.startsWith(href + "/");

  return (
    <>
      <div className="flex items-center justify-between bg-navy-900 px-4 py-3 text-white lg:hidden">
        <Wordmark className="text-lg" />
        <button
          type="button"
          className="rounded-md p-2 hover:bg-navy-700"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls="sidebar"
          onClick={() => setOpen(!open)}
        >
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
      </div>
      <div className="shrink-0 lg:w-64 lg:bg-navy-900">
      <aside
        id="sidebar"
        className={`${open ? "block" : "hidden"} w-full shrink-0 bg-navy-900 text-slate-200 lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:flex-col`}
      >
        <div className="hidden px-5 pt-6 pb-4 lg:block">
          <Wordmark className="text-xl text-white" />
        </div>
        <div className="mx-3 mb-3 rounded-lg bg-navy-800 px-3 py-2">
          <p className="text-xs text-slate-400">Organisation</p>
          <p className="truncate text-sm font-medium text-white">{orgName}</p>
        </div>
        <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pb-4">
          {groups.map((g, i) => (
            <div key={i} className="mb-4">
              {g.title && <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">{g.title}</p>}
              {g.items.map((it) => (
                <Link
                  key={it.href}
                  href={it.href}
                  onClick={() => setOpen(false)}
                  aria-current={isActive(it.href) ? "page" : undefined}
                  className={`block rounded-lg px-3 py-2 text-sm ${
                    isActive(it.href) ? "bg-brand-600 text-white" : "hover:bg-navy-700 hover:text-white"
                  }`}
                >
                  {it.label}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="border-t border-navy-700 px-5 py-4">
          <p className="truncate text-sm font-medium text-white">{userName}</p>
          <p className="text-xs text-slate-400">{role.charAt(0) + role.slice(1).toLowerCase()}</p>
          <form action={logoutAction} className="mt-2">
            <button className="text-sm text-slate-300 hover:text-white hover:underline">Sign out</button>
          </form>
        </div>
      </aside>
      </div>
    </>
  );
}
