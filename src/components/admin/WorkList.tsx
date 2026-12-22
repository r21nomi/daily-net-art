"use client";

import Link from "next/link";
import { useState } from "react";
import type { WorkWithSource } from "@/db/works";
import { KIND_LABELS } from "@/lib/kinds";

const FILTERS = {
  all: { label: "すべて", test: () => true },
  published: { label: "公開中", test: (w: WorkWithSource) => w.published },
  hidden: { label: "非公開", test: (w: WorkWithSource) => !w.published },
  undescribed: { label: "説明なし", test: (w: WorkWithSource) => w.description === "" },
} as const;

type FilterKey = keyof typeof FILTERS;
const isFilterKey = (value: string): value is FilterKey => value in FILTERS;

export function WorkList({ works }: { works: WorkWithSource[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const needle = query.trim().toLowerCase();
  const shown = works
    .filter(FILTERS[filter].test)
    .filter((w) => [w.title, w.artist, w.url].some((s) => s.toLowerCase().includes(needle)));
  return (
    <>
      <div className="filters">
        <input type="search" aria-label="作品を検索" placeholder="作品名・作者・URLで検索" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select aria-label="絞り込み" value={filter} onChange={(e) => { if (isFilterKey(e.target.value)) setFilter(e.target.value); }}>
          {Object.entries(FILTERS).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </div>
      <p className="muted">{shown.length}件</p>
      <ul className="rows">
        {shown.map((w) => (
          <li key={w.id}>
            <span className="main">
              <b>{w.title}</b>
              {!w.published && <span className="state">非公開</span>}
              <small>{[w.artist, w.year, KIND_LABELS[w.kind], w.sourceName].filter(Boolean).join(" · ")}</small>
              <small>{w.url}</small>
              {w.note && <small>メモ: {w.note}</small>}
            </span>
            <Link className="btn" href={`/admin/works/${w.id}`} prefetch={false} aria-label={`${w.title}を編集`}>編集</Link>
          </li>
        ))}
      </ul>
    </>
  );
}
