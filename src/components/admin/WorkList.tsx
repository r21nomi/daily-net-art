"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import type { WorkWithSource } from "@/db/works";
import { KIND_LABELS } from "@/lib/kinds";
import { thumbnailUrl } from "@/lib/work-view";

const FILTERS = {
  all: { label: "すべて", test: () => true },
  published: { label: "公開中", test: (w: WorkWithSource) => w.published },
  hidden: { label: "非公開", test: (w: WorkWithSource) => !w.published },
  undescribed: { label: "説明なし", test: (w: WorkWithSource) => w.description === "" },
  unpictured: { label: "サムネイルなし", test: (w: WorkWithSource) => w.thumbnailAt === null },
  uploaded: { label: "画像を変更済み", test: (w: WorkWithSource) => w.thumbnailOrigin === "upload" },
} as const;

type FilterKey = keyof typeof FILTERS;
const isFilterKey = (value: string): value is FilterKey => value in FILTERS;

function RowThumbnail({ work }: { work: WorkWithSource }) {
  const src = thumbnailUrl(work);
  return (
    <span className="row-thumb">
      {src && <Image src={src} alt="" width={96} height={60} loading="lazy" unoptimized />}
    </span>
  );
}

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
            <RowThumbnail work={w} />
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
