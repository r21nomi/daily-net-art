"use client";

import Link from "next/link";
import { useState } from "react";
import { KIND_LABELS, KINDS, type Kind } from "@/lib/kinds";

type Item = { id: number; title: string; kind: Kind };

const FILTERS = [{ value: null, label: "すべて" }, ...KINDS.map((value) => ({ value, label: KIND_LABELS[value] }))];

export function Collection({ works }: { works: Item[] }) {
  const [filter, setFilter] = useState<Kind | null>(null);
  const shown = filter ? works.filter((w) => w.kind === filter) : works;
  return (
    <section className="all">
      <div className="wrap">
        <h2>収録作品</h2>
        <p className="lead">{works.length}作品。種類で絞り込んで、気になったものを選べます。</p>
        <div className="chips" role="group" aria-label="種類で絞り込み">
          {FILTERS.map(({ value, label }) => (
            <button key={label} type="button" className="pill" aria-pressed={filter === value} onClick={() => setFilter(value)}>
              {label}
            </button>
          ))}
        </div>
        <ul className="list">
          {shown.map((w) => (
            <li key={w.id}>
              <Link href={`/w/${w.id}`} prefetch={false}><b>{w.title}</b><span>{KIND_LABELS[w.kind]}</span></Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
