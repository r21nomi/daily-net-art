import { saveWork } from "@/app/admin/actions";
import { WorkForm } from "@/components/admin/WorkForm";
import { getDb } from "@/db/client";
import { listSources } from "@/db/sources";
import { requireAdmin } from "@/lib/auth";

export default async function NewWorkPage() {
  await requireAdmin();
  const sources = await listSources(getDb());
  return (
    <>
      <h1>作品を追加</h1>
      <WorkForm action={saveWork.bind(null, null)} sources={sources} />
    </>
  );
}
