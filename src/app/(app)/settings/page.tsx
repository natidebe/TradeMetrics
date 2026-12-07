import Link from "next/link";
import { lookups, kinds } from "@/lib/data";
import { ActionForm } from "@/components/Forms";
import { changeLookup, signOut } from "@/app/actions";
export default async function Settings() {
  const lists = await lookups();
  return (
    <>
      <header>
        <h1>Settings</h1>
      </header>
      <section className="panel">
        <h2>Journal data</h2>
        <div className="actions">
          <Link href="/import">Import from Excel</Link>
          <a href="/api/export" download>
            Export JSON
          </a>
        </div>
      </section>
      {kinds.map((kind) => (
        <section className="panel" key={kind}>
          <h2 className="capitalize">{kind}</h2>
          <ActionForm action={changeLookup} submit="Add label" busy="Adding…">
            <input type="hidden" name="op" value="add" />
            <input type="hidden" name="kind" value={kind} />
            <label>
              New {kind.slice(0, -1)} name
              <input required maxLength={40} name="name" />
            </label>
          </ActionForm>
          {!lists[kind].some((x) => !x.archived_at) && (
            <p>Add a label above to use it on new trades.</p>
          )}
          <ul className="labels">
            {lists[kind]
              .filter((x) => !x.archived_at)
              .map((x) => (
                <li key={x.id}>
                  {x.name}
                  <ActionForm
                    action={changeLookup}
                    submit="Archive"
                    busy="Archiving…"
                    confirm
                  >
                    <input type="hidden" name="op" value="archive" />
                    <input type="hidden" name="id" value={x.id} />
                    <input type="hidden" name="kind" value={kind} />
                  </ActionForm>
                </li>
              ))}
          </ul>
        </section>
      ))}
      <ActionForm action={signOut} submit="Sign out" busy="Signing out…" />
    </>
  );
}
