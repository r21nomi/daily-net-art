"use client";

export default function SiteError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="wrap message">
      <h1>作品を読み込めませんでした</h1>
      <p>少し時間をおいて、もう一度お試しください。</p>
      <button type="button" className="pill" onClick={retry}>もう一度読み込む</button>
    </main>
  );
}
