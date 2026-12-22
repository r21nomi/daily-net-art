"use client";

export default function AdminError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <>
      <h1>処理に失敗しました</h1>
      <p>変更は保存されていない可能性があります。もう一度お試しください。</p>
      <button type="button" className="btn" onClick={retry}>もう一度読み込む</button>
    </>
  );
}
