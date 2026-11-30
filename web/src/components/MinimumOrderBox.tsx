"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

// Minimum order per material group, read from /api/materialGroups (edited in the admin panel's shipping tab).
const GROUP_LABELS: Record<string, string> = {
  "Colors and Accessories": "צבעים ומוצרים נלווים",
  Powders: "אבקות (דבקים וטיח)",
  "Gypsum and Tracks": "גבס ומסלולים",
};
const GROUP_ORDER = ["Colors and Accessories", "Powders", "Gypsum and Tracks"];
const DEFAULT_GROUPS = [
  { groupName: "Colors and Accessories", minPrice: 1800 },
  { groupName: "Powders", minPrice: 2500 },
  { groupName: "Gypsum and Tracks", minPrice: 4200 },
];

type Group = { groupName: string; minPrice: number };

export default function MinimumOrderBox() {
  const [groups, setGroups] = useState<Group[]>(DEFAULT_GROUPS);

  useEffect(() => {
    let cancelled = false;
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/materialGroups`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !Array.isArray(data)) return;
        const known = data.filter((g: Group) => GROUP_LABELS[g.groupName] && Number(g.minPrice) > 0);
        if (known.length) {
          setGroups(known.sort((a: Group, b: Group) => GROUP_ORDER.indexOf(a.groupName) - GROUP_ORDER.indexOf(b.groupName)));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex flex-col gap-3.5 border border-lavan-line bg-white p-7">
      <h2 className="text-lg font-medium text-lavan-navy">מינימום הזמנה לפי קבוצה</h2>
      <dl className="flex flex-col">
        {groups.map((g, i) => (
          <div
            key={g.groupName}
            className={`flex justify-between gap-4 py-2.5 ${i < groups.length - 1 ? "border-b border-lavan-line" : ""}`}
          >
            <dt className="text-lavan-muted">{GROUP_LABELS[g.groupName]}</dt>
            <dd className="font-medium text-lavan-navy tabular-nums">{Number(g.minPrice).toLocaleString("he-IL")} ₪</dd>
          </div>
        ))}
      </dl>
      <p className="flex items-center gap-2 text-[13px] text-lavan-goldD">
        <span className="h-px w-4 bg-lavan-gold" aria-hidden="true" />
        הובלה חינם בהזמנה מעל המינימום*
      </p>
      <Link href="/delivery-days" className="text-sm text-lavan-goldD underline underline-offset-4 hover:text-lavan-navy">
        ימי חלוקה לפי אזור
      </Link>
    </div>
  );
}
