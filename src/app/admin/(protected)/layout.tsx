import Link from "next/link";
import { logout } from "@/app/admin/auth-actions";
import { requireAdmin } from "@/lib/auth";

export default async function ProtectedLayout({ children }: LayoutProps<"/admin">) {
  await requireAdmin();
  return (
    <>
      <header className="admin-header">
        <div className="wrap">
          <nav aria-label="管理メニュー">
            <Link href="/admin">作品</Link>
            <Link href="/admin/sources">出典</Link>
            <Link href="/admin/schedule">表示予定</Link>
            <Link href="/">サイトを見る</Link>
          </nav>
          <form action={logout}><button className="pill" type="submit">ログアウト</button></form>
        </div>
      </header>
      <main className="wrap admin-main">{children}</main>
    </>
  );
}
