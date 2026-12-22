import Link from "next/link";
import { WorkList } from "@/components/admin/WorkList";
import { getDb } from "@/db/client";
import { listAllWorks } from "@/db/works";
import { requireAdmin } from "@/lib/auth";

export default async function WorksPage() {
  await requireAdmin();
  const works = await listAllWorks(getDb());
  return (
    <>
      <div className="admin-row">
        <h1>作品</h1>
        <Link className="btn primary" href="/admin/works/new">作品を追加</Link>
      </div>
      <WorkList works={works} />
    </>
  );
}
