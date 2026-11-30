"use client";

import { useEffect, useState } from "react";

// Figures are edited in the admin panel (/api/site-stats). The defaults are the current approved
// values so the box renders complete before the API answers.
const DEFAULT_STATS = { clients: 286, supplyPoints: 346 };

function useCountUp(end: number, duration = 1600) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setValue(end);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      setValue(Math.round(end * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [end, duration]);

  return value;
}

function Stat({ end, label }: { end: number; label: string }) {
  const value = useCountUp(end);
  return (
    <div className="flex flex-col gap-1.5 border-t border-lavan-gold pt-3.5">
      <span className="font-latin text-[40px] md:text-[44px] leading-none text-lavan-goldL tabular-nums" aria-hidden="true">
        {value.toLocaleString("he-IL")}
      </span>
      <span className="sr-only">{`${end.toLocaleString("he-IL")} ${label}`}</span>
      <span className="text-sm text-lavan-mist" aria-hidden="true">{label}</span>
    </div>
  );
}

export default function HeroStats() {
  const [stats, setStats] = useState(DEFAULT_STATS);

  useEffect(() => {
    let cancelled = false;
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/site-stats`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const clients = Number(data.clients);
        const supplyPoints = Number(data.supplyPoints);
        if (clients > 0 && supplyPoints > 0) setStats({ clients, supplyPoints });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex flex-col gap-6 bg-lavan-navy p-7 text-white">
      <div className="grid grid-cols-2 gap-5">
        <Stat end={stats.supplyPoints} label="נקודות אספקה" />
        <Stat end={stats.clients} label="לקוחות חוזרים" />
      </div>
      <div className="flex flex-col gap-2 border-t border-lavan-navy3 pt-4 text-sm">
        <span className="text-lavan-mist">חלק מקבוצת LAVAN · ישראל · פולין · גרמניה</span>
        <a
          href="https://lavan.pl"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 self-start text-lavan-goldL transition-colors hover:text-white"
        >
          לאתר שלנו בפולין: LAVAN PL
          <span aria-hidden="true">↗</span>
          <span className="sr-only">(נפתח בחלון חדש)</span>
        </a>
      </div>
    </div>
  );
}
