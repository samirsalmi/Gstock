import { useEffect, useMemo, useState } from "react";
import { Pencil, Plus, ShoppingCart, Trash2, Truck, X } from "lucide-react";
import { useStore } from "../lib/store";
import { creerAchat, enregistrerFournisseur, supprimerAchat, supprimerFournisseur } from "../lib/achats";
import { dateFr, dinars, montant } from "../lib/format";
import { cn, matches, NOMBRE_INVALIDE, parseNumber, saisieInvalide, today, uid } from "../lib/utils";
import { errorMessage } from "../lib/backend";
import type { Achat, Fournisseur } from "../lib/types";
import { PageHeader } from "../components/Layout";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { ConfirmDialog, Dialog } from "../components/ui/dialog";
import { Field, Input, Select, Textarea } from "../components/ui/input";
import { Table, Td, Th, Tr } from "../components/ui/table";
import { EmptyState, SearchInput } from "../components/common";
import { useToast } from "../components/ui/toast";

export function AchatsPage() {
  const [onglet, setOnglet] = useState<"achats" | "fournisseurs">("achats");
  return (
    <>
      <PageHeader title="Achats" description="Pièces achetées chez vos fournisseurs. Un achat fait entrer les pièces en stock." />
      <div className="mb-6 flex gap-1 border-b border-slate-200">
        {(
          [
            ["achats", "Achats"],
            ["fournisseurs", "Fournisseurs"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setOnglet(id)}
            className={cn(
              "-mb-px cursor-pointer border-b-2 px-4 py-2 text-sm font-medium",
              onglet === id ? "border-blue-700 text-blue-700" : "border-transparent text-slate-500 hover:text-slate-900",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {onglet === "achats" ? <OngletAchats /> : <OngletFournisseurs />}
    </>
  );
}

function OngletAchats() {
  const { db, update } = useStore();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [nouveau, setNouveau] = useState(false);
  const [detail, setDetail] = useState<Achat | null>(null);
  const [suppr, setSuppr] = useState<Achat | null>(null);
  const rows = useMemo(
    () =>
      db.achats
        .filter((a) => matches(q, a.fournisseurNom, a.reference, ...a.lignes.map((l) => l.designation)))
        .sort((a, b) => b.date.localeCompare(a.date) || b.creeLe.localeCompare(a.creeLe)),
    [db.achats, q],
  );

  return (
    <Card>
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-4">
        <SearchInput value={q} onChange={setQ} placeholder="Fournisseur, n° de facture, pièce…" />
        <Button onClick={() => setNouveau(true)} disabled={db.pieces.length === 0} title={db.pieces.length === 0 ? "Ajoutez d'abord des pièces au stock" : undefined}>
          <Plus /> Nouvel achat
        </Button>
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={<ShoppingCart />} title="Aucun achat" text="Enregistrez vos achats pour suivre vos fournisseurs et vos vraies marges." />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Date</Th>
              <Th>Fournisseur</Th>
              <Th>N° facture fournisseur</Th>
              <Th>Pièces</Th>
              <Th className="text-right">Total</Th>
              <Th className="w-12" />
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <Tr key={a.id} onClick={() => setDetail(a)}>
                <Td>{dateFr(a.date)}</Td>
                <Td className="font-medium text-slate-900">{a.fournisseurNom || "—"}</Td>
                <Td>{a.reference}</Td>
                <Td className="max-w-md truncate">{a.lignes.map((l) => `${l.quantite} × ${l.designation}`).join(", ")}</Td>
                <Td className="text-right font-medium">{dinars(a.total)}</Td>
                <Td>
                  <Button
                    size="icon"
                    variant="ghost"
                    title="Supprimer"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSuppr(a);
                    }}
                  >
                    <Trash2 />
                  </Button>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      <NouvelAchatDialog open={nouveau} onClose={() => setNouveau(false)} />
      <Dialog open={!!detail} onClose={() => setDetail(null)} wide title={`Achat du ${dateFr(detail?.date)}`} description={[detail?.fournisseurNom, detail?.reference].filter(Boolean).join(" · ")}>
        {detail && (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Pièce</Th>
                  <Th className="text-right">Qté</Th>
                  <Th className="text-right">Prix unitaire</Th>
                  <Th className="text-right">Montant</Th>
                </tr>
              </thead>
              <tbody>
                {detail.lignes.map((l) => (
                  <Tr key={l.id}>
                    <Td>{l.designation}</Td>
                    <Td className="text-right">{l.quantite}</Td>
                    <Td className="text-right">{montant(l.prixUnitaire)}</Td>
                    <Td className="text-right">{montant(l.quantite * l.prixUnitaire)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <p className="mt-4 text-right font-semibold">Total : {dinars(detail.total)}</p>
            {detail.notes && <p className="mt-2 text-sm text-slate-600">{detail.notes}</p>}
          </>
        )}
      </Dialog>
      <ConfirmDialog
        open={!!suppr}
        onClose={() => setSuppr(null)}
        title="Supprimer cet achat ?"
        message="Les pièces de cet achat seront retirées du stock."
        confirmLabel="Supprimer"
        destructive
        onConfirm={() => {
          if (!suppr) return;
          update((d) => supprimerAchat(d, suppr.id));
          toast.success("Achat supprimé.");
        }}
      />
    </Card>
  );
}

interface LigneAchatSaisie {
  id: string;
  pieceId: string;
  quantite: string;
  prixUnitaire: string;
}

function NouvelAchatDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { db, update } = useStore();
  const toast = useToast();
  const [date, setDate] = useState(today());
  const [fournisseurId, setFournisseurId] = useState("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [lignes, setLignes] = useState<LigneAchatSaisie[]>([]);
  const [err, setErr] = useState("");
  const [nouveauFournisseur, setNouveauFournisseur] = useState(false);
  const pieces = [...db.pieces].sort((a, b) => a.designation.localeCompare(b.designation, "fr"));

  useEffect(() => {
    if (!open) return;
    setDate(today());
    setFournisseurId("");
    setReference("");
    setNotes("");
    setLignes([{ id: uid(), pieceId: "", quantite: "1", prixUnitaire: "" }]);
    setErr("");
  }, [open]);

  const total = lignes.reduce((s, l) => s + parseNumber(l.quantite) * parseNumber(l.prixUnitaire), 0);
  const set = (id: string, patch: Partial<LigneAchatSaisie>) => setLignes((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  function enregistrer() {
    setErr("");
    const remplies = lignes.filter((l) => l.pieceId);
    if (remplies.length === 0) return setErr("Ajoutez au moins une pièce.");
    for (const l of remplies) {
      if (saisieInvalide(l.quantite) || parseNumber(l.quantite) <= 0) return setErr(`Quantité. ${NOMBRE_INVALIDE}`);
      if (saisieInvalide(l.prixUnitaire)) return setErr(`Prix. ${NOMBRE_INVALIDE}`);
    }
    try {
      update((d) =>
        creerAchat(d, {
          date,
          fournisseurId: fournisseurId || null,
          reference,
          notes,
          lignes: remplies.map((l) => ({ pieceId: l.pieceId, quantite: parseNumber(l.quantite), prixUnitaire: parseNumber(l.prixUnitaire) })),
        }),
      );
      toast.success("Achat enregistré, pièces ajoutées au stock.");
      onClose();
    } catch (e) {
      setErr(errorMessage(e));
    }
  }

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        wide
        title="Nouvel achat"
        footer={
          <>
            <Button variant="outline" onClick={onClose}>
              Annuler
            </Button>
            <Button onClick={enregistrer}>Enregistrer l'achat</Button>
          </>
        }
      >
        <div className="grid grid-cols-3 gap-4">
          <Field label="Fournisseur" className="col-span-2">
            <div className="flex gap-2">
              <Select value={fournisseurId} onChange={(e) => setFournisseurId(e.target.value)}>
                <option value="">— Sans fournisseur —</option>
                {[...db.fournisseurs]
                  .sort((a, b) => a.nom.localeCompare(b.nom, "fr"))
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nom}
                    </option>
                  ))}
              </Select>
              <Button variant="outline" onClick={() => setNouveauFournisseur(true)}>
                <Plus /> Nouveau
              </Button>
            </div>
          </Field>
          <Field label="Date">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value || today())} />
          </Field>
          <Field label="N° de facture du fournisseur" className="col-span-3">
            <Input value={reference} onChange={(e) => setReference(e.target.value)} />
          </Field>
          <div className="col-span-3 flex flex-col gap-2">
            <p className="text-sm font-medium text-slate-700">Pièces reçues</p>
            {lignes.map((l) => (
              <div key={l.id} className="flex gap-2">
                <Select
                  className="flex-1"
                  value={l.pieceId}
                  onChange={(e) => {
                    const p = db.pieces.find((x) => x.id === e.target.value);
                    set(l.id, { pieceId: e.target.value, prixUnitaire: p ? String(p.prixAchat) : l.prixUnitaire });
                  }}
                >
                  <option value="">— Choisir une pièce —</option>
                  {pieces.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.designation}
                      {p.reference ? ` (${p.reference})` : ""} — stock : {p.quantite}
                    </option>
                  ))}
                </Select>
                <Input className="w-20 text-right" inputMode="decimal" value={l.quantite} onChange={(e) => set(l.id, { quantite: e.target.value })} title="Quantité" />
                <Input className="w-32 text-right" inputMode="decimal" value={l.prixUnitaire} onChange={(e) => set(l.id, { prixUnitaire: e.target.value })} placeholder="Prix unit." title="Prix d'achat unitaire (DA)" />
                <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => setLignes(lignes.filter((x) => x.id !== l.id))} title="Retirer">
                  <X />
                </Button>
              </div>
            ))}
            <div className="flex items-center justify-between">
              <Button size="sm" variant="outline" onClick={() => setLignes([...lignes, { id: uid(), pieceId: "", quantite: "1", prixUnitaire: "" }])}>
                <Plus /> Ajouter une pièce
              </Button>
              <span className="text-sm font-semibold">Total : {dinars(total)}</span>
            </div>
            <p className="text-xs text-slate-500">Le prix d'achat de chaque pièce est mis à jour avec le prix saisi.</p>
          </div>
          <Field label="Notes" className="col-span-3">
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          {err && <p className="col-span-3 text-sm text-red-600">{err}</p>}
        </div>
      </Dialog>
      <FournisseurDialog open={nouveauFournisseur} onClose={() => setNouveauFournisseur(false)} onSaved={(f) => setFournisseurId(f.id)} />
    </>
  );
}

function OngletFournisseurs() {
  const { db, update } = useStore();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<{ open: boolean; f: Fournisseur | null }>({ open: false, f: null });
  const [suppr, setSuppr] = useState<Fournisseur | null>(null);
  const rows = db.fournisseurs
    .filter((f) => matches(q, f.nom, f.telephone))
    .map((f) => {
      const achats = db.achats.filter((a) => a.fournisseurId === f.id);
      return { f, nb: achats.length, total: achats.reduce((s, a) => s + a.total, 0), dernier: achats.map((a) => a.date).sort().pop() };
    })
    .sort((a, b) => a.f.nom.localeCompare(b.f.nom, "fr"));

  return (
    <Card>
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-4">
        <SearchInput value={q} onChange={setQ} placeholder="Nom, téléphone…" />
        <Button onClick={() => setEdit({ open: true, f: null })}>
          <Plus /> Nouveau fournisseur
        </Button>
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={<Truck />} title="Aucun fournisseur" />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Nom</Th>
              <Th>Téléphone</Th>
              <Th className="text-right">Achats</Th>
              <Th className="text-right">Total acheté</Th>
              <Th>Dernier achat</Th>
              <Th className="w-24" />
            </tr>
          </thead>
          <tbody>
            {rows.map(({ f, nb, total, dernier }) => (
              <Tr key={f.id}>
                <Td className="font-medium text-slate-900">{f.nom}</Td>
                <Td>{f.telephone}</Td>
                <Td className="text-right">{nb}</Td>
                <Td className="text-right">{dinars(total)}</Td>
                <Td>{dateFr(dernier)}</Td>
                <Td>
                  <div className="flex justify-end gap-1">
                    <Button size="icon" variant="ghost" title="Modifier" onClick={() => setEdit({ open: true, f })}>
                      <Pencil />
                    </Button>
                    <Button size="icon" variant="ghost" title="Supprimer" onClick={() => setSuppr(f)}>
                      <Trash2 />
                    </Button>
                  </div>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      <FournisseurDialog open={edit.open} fournisseur={edit.f} onClose={() => setEdit({ open: false, f: null })} />
      <ConfirmDialog
        open={!!suppr}
        onClose={() => setSuppr(null)}
        title="Supprimer ce fournisseur ?"
        message={suppr && `${suppr.nom} sera supprimé. Ses achats restent enregistrés, avec son nom.`}
        confirmLabel="Supprimer"
        destructive
        onConfirm={() => {
          if (!suppr) return;
          update((d) => supprimerFournisseur(d, suppr.id));
          toast.success("Fournisseur supprimé.");
        }}
      />
    </Card>
  );
}

function FournisseurDialog({
  open,
  onClose,
  fournisseur,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  fournisseur?: Fournisseur | null;
  onSaved?: (f: Fournisseur) => void;
}) {
  const { update } = useStore();
  const toast = useToast();
  const [form, setForm] = useState({ nom: "", telephone: "", adresse: "", notes: "" });
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!open) return;
    setErr("");
    setForm({
      nom: fournisseur?.nom ?? "",
      telephone: fournisseur?.telephone ?? "",
      adresse: fournisseur?.adresse ?? "",
      notes: fournisseur?.notes ?? "",
    });
  }, [open, fournisseur]);

  function submit() {
    if (!form.nom.trim()) return setErr("Le nom est obligatoire.");
    const f = update((d) =>
      enregistrerFournisseur(
        d,
        { nom: form.nom.trim(), telephone: form.telephone.trim(), adresse: form.adresse.trim(), notes: form.notes.trim() },
        fournisseur?.id,
      ),
    );
    toast.success(fournisseur ? "Fournisseur modifié." : "Fournisseur ajouté.");
    onSaved?.(f);
    onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={fournisseur ? "Modifier le fournisseur" : "Nouveau fournisseur"}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button onClick={submit}>Enregistrer</Button>
        </>
      }
    >
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field label="Nom" required error={err}>
          <Input autoFocus value={form.nom} onChange={(e) => setForm({ ...form, nom: e.target.value })} />
        </Field>
        <Field label="Téléphone">
          <Input value={form.telephone} onChange={(e) => setForm({ ...form, telephone: e.target.value })} />
        </Field>
        <Field label="Adresse">
          <Input value={form.adresse} onChange={(e) => setForm({ ...form, adresse: e.target.value })} />
        </Field>
        <Field label="Notes">
          <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </Field>
        <button type="submit" className="hidden" />
      </form>
    </Dialog>
  );
}
