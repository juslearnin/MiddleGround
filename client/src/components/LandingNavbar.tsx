"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { BrandLogo } from "./BrandLogo";

interface LandingNavbarProps {
  onCreateRoom: () => void;
}

const NAV_LINKS = [
  { label: "Features", href: "#features" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "Technology", href: "#technology" },
  { label: "About", href: "#about" },
];

export function LandingNavbar({ onCreateRoom }: LandingNavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/70 bg-[#05070e]/75 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:px-8">
        <BrandLogo />

        <nav className="hidden items-center gap-7 md:flex" aria-label="Main navigation">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-sm font-medium text-slate-300 transition hover:text-cyan-300"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <Link
            href="/workspace?demo=true"
            className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-300 transition hover:text-white"
          >
            Live Demo
          </Link>
          <button
            type="button"
            onClick={onCreateRoom}
            className="mg-btn-primary rounded-xl px-4 py-2 text-sm font-semibold"
          >
            Get Started
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/70 text-slate-200 md:hidden"
          aria-label="Toggle navigation menu"
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {menuOpen ? (
        <div className="border-t border-slate-800/70 bg-[#070b15]/95 px-5 py-4 backdrop-blur-xl md:hidden">
          <div className="flex flex-col gap-3">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-2 py-1.5 text-sm font-medium text-slate-200 hover:bg-slate-800/60"
              >
                {link.label}
              </a>
            ))}
            <div className="mt-2 flex flex-col gap-2 border-t border-slate-800/70 pt-3">
              <Link
                href="/workspace?demo=true"
                onClick={() => setMenuOpen(false)}
                className="mg-btn-secondary rounded-xl px-4 py-2.5 text-center text-sm font-medium"
              >
                Open Bengaluru Demo
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onCreateRoom();
                }}
                className="mg-btn-primary rounded-xl px-4 py-2.5 text-sm font-semibold"
              >
                Get Started
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
}
