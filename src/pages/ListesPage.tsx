import { useMemo, useState } from "react";
import { MarqueLogo } from "../components/MarqueLogo";
import { Combine, Pencil, Plus, Trash2 } from "lucide-react";
import { useStore } from "../lib/store";
import {
  ajouterCategorie,
  ajouterMarquePiece,
  ajouterMarqueVehicule,
  ajouterModele,
  fusionner,
  libelleUsage,
  memeNom,
  renommer,
  supprimer,
  trier,
  trouverMarque,
  usage,
  type TypeListe,
} from "../lib/listes";
import { errorMessage } from "../lib/backend";
import type { Db, Prestation } from "../lib/types";
import { dinars } from "../lib/format";
import { NOMBRE_INVALIDE, parseNumber, saisieInvalide, uid, matches } from "../lib/utils";
import { Table, Td, Th, Tr } from "../components/ui/table";
import { Combobox } from "../components/ui/combobox";
import { ConfirmDialog } from "../components/ui/dialog";
import { SearchInput } from "../components/common";
import { cn } from "../lib/utils";
import { PageHeader } from "../components/Layout";
import { Card, CardHeader } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Dialog } from "../components/ui/dialog";
import { Field, Input, Select } from "../components/ui/input";
import { useToast } from "../components/ui/toast";

type Onglet = "prestations" | "categories" | "marquesPieces" | "vehicules";

const ONGLETS: { id: Onglet; label: string }[] = [
  { id: "prestations", label: "Prestations et tarifs" },
  { id: "categories", label: "Catégories" },
  { id: "marquesPieces", label: "Marques de pièces" },
  { id: "vehicules", label: "Marques et modèles de véhicules" },
];

export function ListesPage() {
  const [onglet, setOnglet] = useState<Onglet>("prestations");
  return (
    <>
      <PageHeader
        title="Listes"
        description="Les suggestions proposées pendant la saisie. Toute nouvelle valeur saisie s'ajoute ici automatiquement."
      />
      <div className="mb-6 flex gap-1 border-b border-slate-200">
        {ONGLETS.map((o) => (
          <button
            key={o.id}
            onClick={() => setOnglet(o.id)}
            className={cn(
              "-mb-px cursor-pointer border-b-2 px-4 py-2 text-sm font-medium transition-colors",
              onglet === o.id ? "border-blue-700 text-blue-700" : "border-transparent text-slate-500 hover:text-slate-900",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
      {onglet === "prestations" && <PrestationsEditor />}
      {onglet === "categories" && <ListeEditor type="categories" titre="Catégories de pièces" />}
      {onglet === "marquesPieces" && <ListeEditor type="marquesPieces" titre="Marques de pièces" />}
      {onglet === "vehicules" && <OngletVehicules />}
    </>
  );
}

function OngletVehicules() {
  const { db } = useStore();
  const [marque, setMarque] = useState<string>(() => trier(db.listes.marquesVehicules.map((m) => m.nom))[0] ?? "");
  const existe = trouverMarque(db, marque);
  return (
    <div className="grid grid-cols-2 gap-6">
      <ListeEditor type="marquesVehicules" titre="Marques" selection={existe?.nom} onSelect={setMarque} />
      {existe ? (
        <ListeEditor type="modeles" marque={existe.nom} titre={`Modèles ${existe.nom}`} />
      ) : (
        <Card className="flex items-center justify-center p-10 text-sm text-slate-500">Choisissez une marque à gauche.</Card>
      )}
    </div>
  );
}

function ListeEditor({
  type,
  titre,
  marque,
  selection,
  onSelect,
}: {
  type: TypeListe;
  titre: string;
  marque?: string;
  selection?: string;
  onSelect?: (nom: string) => void;
}) {
  const { db, update } = useStore();
  const toast = useToast();
  const [nouveau, setNouveau] = useState("");
  const [renomme, setRenomme] = useState<{ nom: string; valeur: string } | null>(null);
  const [fusion, setFusion] = useState<{ nom: string; cible: string; pourSupprimer: boolean } | null>(null);

  const items = useMemo(() => {
    const brut =
      type === "categories"
        ? db.listes.categories
        : type === "marquesPieces"
          ? db.listes.marquesPieces
          : type === "marquesVehicules"
            ? db.listes.marquesVehicules.map((m) => m.nom)
            : trouverMarque(db, marque ?? "")?.modeles ?? [];
    return trier(brut).map((nom) => ({ nom, u: usage(db, type, nom, marque) }));
  }, [db, type, marque]);

  function agir(fn: (d: Db) => void, ok: string) {
    try {
      update(fn);
      toast.success(ok);
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    }
  }

  function ajouter() {
    const v = nouveau.trim();
    if (!v) return;
    if (items.some((i) => memeNom(i.nom, v))) {
      toast.error(`« ${v} » existe déjà.`);
      return;
    }
    const ok = agir((d) => {
      if (type === "categories") ajouterCategorie(d, v);
      else if (type === "marquesPieces") ajouterMarquePiece(d, v);
      else if (type === "marquesVehicules") ajouterMarqueVehicule(d, v);
      else ajouterModele(d, marque!, v);
    }, `« ${v} » ajoutée.`);
    if (!ok) return;
    setNouveau("");
  }

  const autres = (nom: string) => items.filter((i) => i.nom !== nom).map((i) => i.nom);
  const collision = renomme && items.find((i) => memeNom(i.nom, renomme.valeur) && !memeNom(i.nom, renomme.nom));
  const sourceFusion = fusion && items.find((i) => i.nom === fusion.nom);

  return (
    <Card>
      <CardHeader title={titre} description={`${items.length} entrée(s)`} />
      <form
        className="flex gap-2 border-b border-slate-100 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          ajouter();
        }}
      >
        <Input value={nouveau} onChange={(e) => setNouveau(e.target.value)} placeholder="Ajouter une entrée…" />
        <Button type="submit" variant="outline" disabled={!nouveau.trim()}>
          <Plus /> Ajouter
        </Button>
      </form>
      <ul className="max-h-[60vh] divide-y divide-slate-100 overflow-y-auto">
        {items.length === 0 && <li className="px-5 py-6 text-center text-sm text-slate-500">Liste vide.</li>}
        {items.map(({ nom, u }) => (
          <li
            key={nom}
            onClick={onSelect ? () => onSelect(nom) : undefined}
            className={cn(
              "flex items-center gap-3 px-5 py-2",
              onSelect && "cursor-pointer hover:bg-slate-50",
              selection && memeNom(selection, nom) && "bg-blue-50 hover:bg-blue-50",
            )}
          >
            {type === "marquesVehicules" && <MarqueLogo marque={nom} size="sm" />}
            <span className="flex-1 text-sm font-medium text-slate-900">{nom}</span>
            <span className="text-xs text-slate-500">{libelleUsage(u) || "inutilisée"}</span>
            <div className="flex gap-0.5" onClick={(e) => e.stopPropagation()}>
              <Button size="icon" variant="ghost" title="Renommer" onClick={() => setRenomme({ nom, valeur: nom })}>
                <Pencil />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                title="Fusionner dans une autre entrée"
                disabled={items.length < 2}
                onClick={() => setFusion({ nom, cible: "", pourSupprimer: false })}
              >
                <Combine />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                title="Supprimer"
                onClick={() => {
                  if (u.pieces || u.vehicules) setFusion({ nom, cible: "", pourSupprimer: true });
                  else agir((d) => supprimer(d, type, nom, marque), `« ${nom} » supprimée.`);
                }}
              >
                <Trash2 />
              </Button>
            </div>
          </li>
        ))}
      </ul>

      <Dialog
        open={!!renomme}
        onClose={() => setRenomme(null)}
        title="Renommer"
        description={renomme?.nom}
        footer={
          <>
            <Button variant="outline" onClick={() => setRenomme(null)}>
              Annuler
            </Button>
            <Button
              disabled={!renomme?.valeur.trim()}
              onClick={() => {
                if (!renomme) return;
                const r = renomme;
                const ok = agir(
                  (d) => void renommer(d, type, r.nom, r.valeur, marque),
                  collision ? `« ${r.nom} » fusionnée dans « ${collision.nom} ».` : "Entrée renommée.",
                );
                if (ok) {
                  if (onSelect && selection && memeNom(selection, r.nom)) onSelect(collision ? collision.nom : r.valeur.trim());
                  setRenomme(null);
                }
              }}
            >
              {collision ? "Renommer et fusionner" : "Renommer"}
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          <Field label="Nouveau nom">
            <Input autoFocus value={renomme?.valeur ?? ""} onChange={(e) => renomme && setRenomme({ ...renomme, valeur: e.target.value })} />
          </Field>
          {collision && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
              « {collision.nom} » existe déjà : les deux entrées seront fusionnées.
            </p>
          )}
          <p className="text-xs text-slate-500">Les fiches concernées sont mises à jour. Les factures déjà émises ne changent pas.</p>
        </div>
      </Dialog>

      <Dialog
        open={!!fusion}
        onClose={() => setFusion(null)}
        title={fusion?.pourSupprimer ? `Supprimer « ${fusion.nom} »` : `Fusionner « ${fusion?.nom} »`}
        footer={
          <>
            <Button variant="outline" onClick={() => setFusion(null)}>
              Annuler
            </Button>
            <Button
              disabled={!fusion?.cible}
              onClick={() => {
                if (!fusion) return;
                const f = fusion;
                const ok = agir((d) => fusionner(d, type, f.nom, f.cible, marque), `« ${f.nom} » fusionnée dans « ${f.cible} ».`);
                if (ok) {
                  if (onSelect && selection && memeNom(selection, f.nom)) onSelect(f.cible);
                  setFusion(null);
                }
              }}
            >
              Fusionner
            </Button>
          </>
        }
      >
        <div className="grid gap-3 text-sm text-slate-600">
          {fusion?.pourSupprimer && sourceFusion && (
            <p>
              Cette entrée est encore utilisée par {libelleUsage(sourceFusion.u)}. Choisissez l'entrée qui la remplace : ces fiches y
              seront déplacées, puis « {fusion.nom} » sera supprimée.
            </p>
          )}
          {!fusion?.pourSupprimer && sourceFusion && (
            <p>
              {libelleUsage(sourceFusion.u) ? `Les fiches (${libelleUsage(sourceFusion.u)}) passeront` : "Rien ne l'utilise ; elle passera"} sur
              l'entrée choisie, puis « {fusion?.nom} » sera supprimée.
              {type === "marquesVehicules" && " Ses modèles sont ajoutés à la marque choisie."}
            </p>
          )}
          <Field label="Fusionner dans">
            <Select value={fusion?.cible ?? ""} onChange={(e) => fusion && setFusion({ ...fusion, cible: e.target.value })}>
              <option value="">— Choisir —</option>
              {fusion &&
                autres(fusion.nom).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
            </Select>
          </Field>
        </div>
      </Dialog>
    </Card>
  );
}

/** Catalogue des prestations : choisies dans une facture, un devis ou une intervention, elles prennent leur prix. */
function PrestationsEditor() {
  const { db, update } = useStore();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<{ id: string | null; designation: string; prix: string; categorie: string } | null>(null);
  const [suppr, setSuppr] = useState<Prestation | null>(null);
  const [err, setErr] = useState("");
  const categories = [...new Set(db.prestations.map((p) => p.categorie).filter(Boolean))];
  const rows = db.prestations
    .filter((p) => matches(q, p.designation, p.categorie))
    .sort((a, b) => a.categorie.localeCompare(b.categorie, "fr") || a.designation.localeCompare(b.designation, "fr"));

  function enregistrer() {
    if (!edit) return;
    setErr("");
    if (!edit.designation.trim()) return setErr("La désignation est obligatoire.");
    if (saisieInvalide(edit.prix)) return setErr(`Prix. ${NOMBRE_INVALIDE}`);
    if (db.prestations.some((p) => p.id !== edit.id && memeNom(p.designation, edit.designation))) return setErr("Cette prestation existe déjà.");
    update((d) => {
      const data = { designation: edit.designation.trim(), prix: parseNumber(edit.prix), categorie: edit.categorie.trim() };
      if (edit.id) Object.assign(d.prestations.find((p) => p.id === edit.id)!, data);
      else d.prestations.push({ id: uid(), ...data });
    });
    toast.success(edit.id ? "Prestation modifiée." : "Prestation ajoutée.");
    setEdit(null);
  }

  return (
    <Card>
      <CardHeader
        title="Prestations et tarifs"
        description="Proposées pendant la saisie d'un service ; leur prix se remplit tout seul et reste modifiable."
        actions={
          <Button onClick={() => setEdit({ id: null, designation: "", prix: "", categorie: "" })}>
            <Plus /> Nouvelle prestation
          </Button>
        }
      />
      <div className="border-b border-slate-100 p-4">
        <SearchInput value={q} onChange={setQ} placeholder="Rechercher une prestation…" />
      </div>
      <Table>
        <thead>
          <tr>
            <Th>Prestation</Th>
            <Th>Catégorie</Th>
            <Th className="text-right">Prix habituel</Th>
            <Th className="w-24" />
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <Tr key={p.id}>
              <Td className="font-medium text-slate-900">{p.designation}</Td>
              <Td>{p.categorie}</Td>
              <Td className="text-right">{p.prix > 0 ? dinars(p.prix) : <span className="text-slate-400">à définir</span>}</Td>
              <Td>
                <div className="flex justify-end gap-1">
                  <Button size="icon" variant="ghost" title="Modifier" onClick={() => setEdit({ id: p.id, designation: p.designation, prix: p.prix ? String(p.prix) : "", categorie: p.categorie })}>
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
      <Dialog
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit?.id ? "Modifier la prestation" : "Nouvelle prestation"}
        footer={
          <>
            <Button variant="outline" onClick={() => setEdit(null)}>
              Annuler
            </Button>
            <Button onClick={enregistrer}>Enregistrer</Button>
          </>
        }
      >
        {edit && (
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              enregistrer();
            }}
          >
            <Field label="Désignation">
              <Input autoFocus value={edit.designation} onChange={(e) => setEdit({ ...edit, designation: e.target.value })} />
            </Field>
            <Field label="Prix habituel (DA)">
              <Input inputMode="decimal" value={edit.prix} onChange={(e) => setEdit({ ...edit, prix: e.target.value })} />
            </Field>
            <Field label="Catégorie">
              <Combobox value={edit.categorie} onChange={(v) => setEdit({ ...edit, categorie: v })} options={categories} placeholder="Entretien, Freinage…" />
            </Field>
            {err && <p className="text-sm text-red-600">{err}</p>}
            <button type="submit" className="hidden" />
          </form>
        )}
      </Dialog>
      <ConfirmDialog
        open={!!suppr}
        onClose={() => setSuppr(null)}
        title="Supprimer cette prestation ?"
        message={suppr && `${suppr.designation} ne sera plus proposée. Les factures et devis déjà faits ne changent pas.`}
        confirmLabel="Supprimer"
        destructive
        onConfirm={() => {
          if (!suppr) return;
          update((d) => {
            d.prestations = d.prestations.filter((p) => p.id !== suppr.id);
          });
          toast.success("Prestation supprimée.");
        }}
      />
    </Card>
  );
}
