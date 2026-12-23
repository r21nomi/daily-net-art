import Image from "next/image";
import type { ReactNode } from "react";
import type { WorkWithSource } from "@/db/works";
import { formatLong } from "@/lib/dates";
import { KIND_LABELS } from "@/lib/kinds";
import { breakable, cardArt, displayUrl, isNew, thumbnailUrl } from "@/lib/work-view";

type Props = { work: WorkWithSource; day: string | null; today: string };

/** Unpublished works stay in the history, but no longer link out: the site may be gone or hijacked. */
function Card({ work, children }: { work: WorkWithSource; children: ReactNode }) {
  if (!work.published) return <div className="win">{children}</div>;
  return <a className="win" href={work.url} target="_blank" rel="noopener noreferrer">{children}</a>;
}

function when(day: string | null, today: string): string {
  if (!day) return "コレクションから";
  return `${day === today ? "今日の作品 · " : ""}${formatLong(day)}`;
}

/** Drawn while a work has no image yet: colours and shapes made from its url and title. */
function GeneratedArt({ work }: { work: WorkWithSource }) {
  const art = cardArt(work.url, work.title);
  return (
    <>
      <span className="stage-fill" style={{ background: art.background }} />
      {art.shapes.map((shape) => <span key={shape.top + shape.left} className="shape" style={shape} />)}
      <span className="stage-title">{breakable(work.title)}</span>
    </>
  );
}

export function Hero({ work, day, today }: Props) {
  const thumbnail = thumbnailUrl(work);
  return (
    <section className="hero">
      <div className="wrap">
        <Card work={work}>
          <div className="bar"><i /><i /><i /><span className="url dot">{displayUrl(work.url)}</span></div>
          <div className="stage">
            {thumbnail
              ? <Image className="shot" src={thumbnail} alt={`${work.title}の画面`} fill sizes="(max-width: 860px) 100vw, 720px" preload unoptimized />
              : <GeneratedArt work={work} />}
            <svg className="cursor" viewBox="0 0 24 34" aria-hidden="true">
              <path d="M2 2v26l7-7 5 11 5-2-5-11h10z" fill="#fff" stroke="#111" strokeWidth="2.2" strokeLinejoin="round" />
            </svg>
            {work.published && <span className="badge dot">クリックで開く</span>}
          </div>
        </Card>
        <div className="info">
          <p className="when">{when(day, today)}</p>
          <h1>{breakable(work.title)}</h1>
          <p className="who">{[work.artist, work.year].filter(Boolean).join(" · ") || "作者不詳"}</p>
          <div className="tags">
            <span className="tag">{KIND_LABELS[work.kind]}</span>
            {isNew(work.createdAt, day ?? today) && <span className="tag new">新着</span>}
          </div>
          <p className="desc">{work.description || "まだ説明を書いていません。開いてからのお楽しみ。"}</p>
          {work.published
            ? <a className="go" href={work.url} target="_blank" rel="noopener noreferrer">作品を開く →</a>
            : <p>この作品は、現在見られなくなっています。</p>}
          {work.sourceName && <p className="src">出典：{work.sourceName}</p>}
        </div>
      </div>
    </section>
  );
}
