import { notFound } from "next/navigation";
import { removeWork, saveWork } from "@/app/admin/actions";
import { retakeThumbnail, uploadThumbnail } from "@/app/admin/thumbnail-actions";
import { DeleteButton } from "@/components/admin/DeleteButton";
import { ThumbnailEditor } from "@/components/admin/ThumbnailEditor";
import { WorkForm } from "@/components/admin/WorkForm";
import { getDb } from "@/db/client";
import { listSources } from "@/db/sources";
import { getWork } from "@/db/works";
import { requireAdmin } from "@/lib/auth";
import { idSchema } from "@/lib/validation";
import { thumbnailUrl } from "@/lib/work-view";

export default async function EditWorkPage({ params }: PageProps<"/admin/works/[id]">) {
  await requireAdmin();
  const id = idSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const [work, sources] = await Promise.all([getWork(getDb(), id.data), listSources(getDb())]);
  if (!work) notFound();
  return (
    <>
      <h1>作品を編集</h1>
      <WorkForm action={saveWork.bind(null, work.id)} sources={sources} work={work} />
      <h2>サムネイル</h2>
      <ThumbnailEditor
        src={thumbnailUrl(work)}
        origin={work.thumbnailOrigin}
        retake={retakeThumbnail.bind(null, work.id)}
        upload={uploadThumbnail.bind(null, work.id)}
      />
      <h2>削除</h2>
      <p>削除すると元に戻せず、過去に表示した日は「作品なし」になります。隠すだけなら「公開する」を外してください。</p>
      <DeleteButton action={removeWork.bind(null, work.id)} label="作品を削除" confirmation={`「${work.title}」を削除しますか？元に戻せません。`} />
    </>
  );
}
