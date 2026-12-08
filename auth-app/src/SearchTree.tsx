import { Plus, X } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { type SearchTree as Tree, frontierApi } from "./api/frontier";
import { Loader } from "./components/Loader";
import "./searchTree.css";

/**
 * Where automated search looks first (owner, 7 Dec: competitors, then where their people worked before, then every company). One row:
 * the client's competitors as chips, suggested once and changed here, saved at once. Following where their people worked before, and
 * then every other company that fits, happens on its own (server: market/tree.ts), so it is one line, not a setting.
 */
export function SearchTree({ campaignId, readOnly, onChanged }: { campaignId: string; readOnly: boolean; onChanged?: () => void }) {
  const [tree, setTree] = useState<Tree | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");

  useEffect(() => {
    let live = true;
    setTree(null);
    setFailed(false);
    frontierApi.tree(campaignId).then((t) => live && setTree(t), () => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [campaignId]);

  const save = async (competitors: string[]) => {
    if (!tree) return;
    const was = tree;
    setTree({ ...tree, competitors });
    setSaving(true);
    try {
      setTree(await frontierApi.saveTree(campaignId, { competitors, depth: tree.depth }));
      onChanged?.();
    } catch {
      setTree(was);
    } finally {
      setSaving(false);
    }
  };

  const add = () => {
    const n = name.replace(/\s+/g, " ").trim();
    setName("");
    setAdding(false);
    if (!tree || n.length < 2 || tree.competitors.some((c) => c.toLowerCase() === n.toLowerCase())) return;
    void save([...tree.competitors, n]);
  };

  if (failed) return null;
  return (
    <section className="stx" aria-labelledby="stx-h">
      <h3 className="asx-h" id="stx-h">Looks at competitors first {saving && <Loader size="sm" tone="inherit" />}</h3>
      {!tree ? (
        <p className="stx-m"><Loader size="sm" tone="inherit" /> Finding competitors…</p>
      ) : (
        <>
          <ul className="stx-chips" aria-label="Competitors">
            {tree.competitors.map((c) => (
              <li key={c} className="asx-chip">
                {c}
                {!readOnly && (
                  <button type="button" aria-label={`Take ${c} off`} disabled={saving} onClick={() => void save(tree.competitors.filter((x) => x !== c))}>
                    <X size={11} weight="bold" aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
            {!readOnly && (
              <li>
                {adding ? (
                  <form className="stx-add" onSubmit={(e) => { e.preventDefault(); add(); }}>
                    <input autoFocus aria-label="Competitor's name" placeholder="Company name" value={name} maxLength={80}
                      onChange={(e) => setName(e.target.value)} onBlur={() => (name.trim() ? add() : setAdding(false))}
                      onKeyDown={(e) => { if (e.key === "Escape") { setName(""); setAdding(false); } }} />
                  </form>
                ) : (
                  <button type="button" className="asx-add" onClick={() => setAdding(true)}>
                    <Plus size={11} weight="bold" aria-hidden="true" /> Add
                  </button>
                )}
              </li>
            )}
          </ul>
        </>
      )}
    </section>
  );
}
