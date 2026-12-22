import type { Metadata } from "next";
import "./admin.css";

export const metadata: Metadata = { title: "管理画面", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <div className="admin">{children}</div>;
}
