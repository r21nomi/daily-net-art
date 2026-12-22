import { getDb } from "@/db/client";
import { listSources } from "@/db/sources";

export async function SiteFooter() {
  const sources = await listSources(getDb());
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div>
          <h2>しくみ</h2>
          <p>作品は日付ごとに1つずつ、全部を一巡するまで重ならないように選んでいます。新しく見つけた作品には「新着」と表示されます。</p>
        </div>
        <div>
          <h2>作品を集めたソース</h2>
          <ul>
            {sources.map((s) => (
              <li key={s.id}>{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.name}</a> : s.name}</li>
            ))}
          </ul>
          <p>リンク切れの作品があるかもしれません。</p>
        </div>
      </div>
    </footer>
  );
}
