import { removeSource, saveSource } from "@/app/admin/actions";
import { DeleteButton } from "@/components/admin/DeleteButton";
import { SourceForm } from "@/components/admin/SourceForm";
import { getDb } from "@/db/client";
import { listSources } from "@/db/sources";
import { requireAdmin } from "@/lib/auth";

export default async function SourcesPage() {
  await requireAdmin();
  const sources = await listSources(getDb());
  return (
    <>
      <h1>出典</h1>
      <p>作品を見つけた場所です。サイトのフッターに一覧で表示されます。</p>
      <h2>追加</h2>
      <SourceForm action={saveSource.bind(null, null)} submitLabel="追加" />
      <h2>登録済み</h2>
      <ul className="rows">
        {sources.map((s) => (
          <li key={s.id}>
            <div className="main"><SourceForm action={saveSource.bind(null, s.id)} submitLabel="保存" source={s} /></div>
            <span className="muted">{s.workCount}作品</span>
            <DeleteButton
              action={removeSource.bind(null, s.id)}
              label="削除"
              confirmation={`「${s.name}」を削除しますか？${s.workCount}件の作品は残り、出典が空になります。`}
            />
          </li>
        ))}
      </ul>
    </>
  );
}
