import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supprimerPiece } from "../lib/suppression";
import { History, PackagePlus, Package, Pencil, Plus, Trash2 } from "lucide-react";
import { useStore } from "../lib/store";
import { stockBas } from "../lib/billing";
import { dateFr, dinars, montant } from "../lib/format";
import { matches } from "../lib/utils";
import { libelleCompat } from "../lib/listes";
import type { Piece, TypeMouvement } from "../lib/types";
import { PageHeader } from "../components/Layout";
import { Badge, Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { ConfirmDialog, Dialog } from "../components/ui/dialog";
import { Select, Switch } from "../components/ui/input";
import { Table, Td, Th, Tr } from "../components/ui/table";
import { EmptyState, SearchInput } from "../components/common";
import { EntreeStockDialog, PieceDialog } from "../components/forms";
import { useToast } from "../components/ui/toast";

const LIBELLES: Record<TypeMouvement, string> = {
  entree: "Entrée",
  sortie: "Sortie",
  ajustement: "Correction",
  annulation: "Retour (annulation)",
};

export function StockPage() {
  const { db, update } = useStore();
  const toast = useToast();
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  useEffect(() => {
    const v = params.get("q");
    if (v !== null) setQ(v);
  }, [params]);
  const [cat, setCat] = useState("");
  const [basSeulement, setBasSeulement] = useState(false);
  const [edit, setEdit] = useState<{ open: boolean; piece: Piece | null }>({ open: false, piece: null });
  const [entree, setEntree] = useState<Piece | null>(null);
  const [historique, setHistorique] = useState<Piece | null>(null);
  const [suppr, setSuppr] = useState<Piece | null>(null);

  const categories = [...new Set(db.pieces.map((p) => p.categorie).filter(Boolean))].sort();
  const rows = useMemo(
    () =>
      db.pieces
        .filter((p) => matches(q, p.designation, p.reference, p.categorie, p.marque, ...p.compatibilites.map(libelleCompat)))
        .filter((p) => !cat || p.categorie === cat)
        .filter((p) => !basSeulement || stockBas(p))
        .sort((a, b) => a.designation.localeCompare(b.designation, "fr")),
    [db.pieces, q, cat, basSeulement],
  );
  const valeur = db.pieces.reduce((s, p) => s + Math.max(p.quantite, 0) * p.prixAchat, 0);
  const nbBas = db.pieces.filter(stockBas).length;

  function supprimer(p: Piece) {
    update((d) => supprimerPiece(d, p.id));
    toast.success("Pièce supprimée.");
  }

  const mouvements = historique
    ? db.mouvements.filter((m) => m.pieceId === historique.id).sort((a, b) => b.date.localeCompare(a.date))
    : [];

  return (
    <>
      <PageHeader
        title="Stock"
        description={`${db.pieces.length} pièce(s) · valeur au prix d'achat : ${dinars(valeur)}`}
        actions={
          <Button onClick={() => setEdit({ open: true, piece: null })}>
            <Plus /> Nouvelle pièce
          </Button>
        }
      />
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
          <SearchInput value={q} onChange={setQ} placeholder="Désignation, référence, marque, véhicule…" />
          <Select value={cat} onChange={(e) => setCat(e.target.value)} className="w-48">
            <option value="">Toutes catégories</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
          <Switch checked={basSeulement} onChange={setBasSeulement} label={`Stock bas seulement (${nbBas})`} />
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={<Package />} title={db.pieces.length ? "Aucun résultat" : "Aucune pièce en stock"} />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Désignation</Th>
                <Th>Marque</Th>
                <Th>Référence</Th>
                <Th>Catégorie</Th>
                <Th className="text-right">Prix achat</Th>
                <Th className="text-right">Prix vente</Th>
                <Th className="text-right">Quantité</Th>
                <Th className="w-40" />
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <Tr key={p.id}>
                  <Td>
                    <div className="font-medium text-slate-900">{p.designation}</div>
                    <div className="mt-0.5 text-xs text-slate-500" title={p.compatibilites.map(libelleCompat).join(", ")}>
                      {p.compatibilites.length === 0
                        ? "Universelle"
                        : p.compatibilites.slice(0, 2).map(libelleCompat).join(", ") +
                          (p.compatibilites.length > 2 ? ` +${p.compatibilites.length - 2}` : "")}
                    </div>
                  </Td>
                  <Td>{p.marque}</Td>
                  <Td className="font-mono text-xs">{p.reference}</Td>
                  <Td>{p.categorie}</Td>
                  <Td className="text-right">{montant(p.prixAchat)}</Td>
                  <Td className="text-right">{montant(p.prixVente)}</Td>
                  <Td className="text-right">
                    {stockBas(p) ? <Badge tone={p.quantite <= 0 ? "red" : "amber"}>{p.quantite}</Badge> : p.quantite}
                  </Td>
                  <Td>
                    <div className="flex justify-end gap-1">
                      <Button size="icon" variant="ghost" title="Entrée de stock" onClick={() => setEntree(p)}>
                        <PackagePlus />
                      </Button>
                      <Button size="icon" variant="ghost" title="Historique" onClick={() => setHistorique(p)}>
                        <History />
                      </Button>
                      <Button size="icon" variant="ghost" title="Modifier" onClick={() => setEdit({ open: true, piece: p })}>
                        <Pencil />
                      </Button>
                      <Button size="icon" variant="ghost" title="Supprimer" onClick={() => setSuppr(p)}>
                        <Trash2 />
                      </Button>
                    </div>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <PieceDialog open={edit.open} piece={edit.piece} onClose={() => setEdit({ open: false, piece: null })} />
      <EntreeStockDialog open={!!entree} piece={entree} onClose={() => setEntree(null)} />
      <ConfirmDialog
        open={!!suppr}
        onClose={() => setSuppr(null)}
        title="Supprimer cette pièce ?"
        message={
          suppr &&
          (db.factures.some((f) => f.lignes.some((l) => l.pieceId === suppr.id))
            ? `${suppr.designation} sera supprimée du stock. Les factures où elle figure gardent sa désignation, sa référence et son prix.`
            : `${suppr.designation} sera supprimée du stock.`)
        }
        confirmLabel="Supprimer"
        destructive
        onConfirm={() => suppr && supprimer(suppr)}
      />
      <Dialog open={!!historique} onClose={() => setHistorique(null)} wide title="Historique du stock" description={historique?.designation}>
        {mouvements.length === 0 ? (
          <p className="text-sm text-slate-500">Aucun mouvement.</p>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Type</Th>
                <Th>Motif</Th>
                <Th className="text-right">Quantité</Th>
              </tr>
            </thead>
            <tbody>
              {mouvements.map((m) => (
                <Tr key={m.id}>
                  <Td>{dateFr(m.date)}</Td>
                  <Td>{LIBELLES[m.type]}</Td>
                  <Td>{m.motif}</Td>
                  <Td className={m.quantite < 0 ? "text-right text-red-600" : "text-right text-emerald-700"}>
                    {m.quantite > 0 ? `+${m.quantite}` : m.quantite}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Dialog>
    </>
  );
}
