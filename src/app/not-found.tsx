import Link from "next/link";

export default function NotFound() {
  return (
    <main className="wrap" style={{ paddingBlock: 80 }}>
      <h1>ページが見つかりません</h1>
      <Link className="pill" href="/">今日の作品へ</Link>
    </main>
  );
}
