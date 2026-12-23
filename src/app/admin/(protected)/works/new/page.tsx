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
      <p>保存すると、サイトの画面キャプチャーを自動で撮ってサムネイルにします。あとから編集画面で任意の画像に変更できます。</p>
      <WorkForm action={saveWork.bind(null, null)} sources={sources} />
    </>
  );
}
