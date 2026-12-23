import { useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Banknote, FileSpreadsheet, HandCoins, Loader2, Receipt, ShoppingCart, TrendingUp, Wallet } from "lucide-react";
import writeXlsxFile from "write-excel-file/browser";
import { useStore } from "../lib/store";
import { calculerRapport, feuillesExcel, libelleMois, type LigneClassement, type Periode } from "../lib/rapports";
import { dateFr, dinars } from "../lib/format";
import { backend, errorMessage } from "../lib/backend";
import { cn, today } from "../lib/utils";
import { PageHeader } from "../components/Layout";
import { Card, CardBody, CardHeader } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Field, Input } from "../components/ui/input";
import { Table, Td, Th, Tr } from "../components/ui/table";
import { useToast } from "../components/ui/toast";

type Raccourci = "mois" | "moisPrecedent" | "annee" | "anneePrecedente" | "perso";

function periodePour(r: Raccourci, actuelle: Periode): Periode {
  const t = today();
  const [a, m] = [Number(t.slice(0, 4)), Number(t.slice(5, 7))];
  const fin = (an: number, mo: number) => new Date(Date.UTC(an, mo, 0)).toISOString().slice(0, 10);
  const pad = (n: number) => String(n).padStart(2, "0");
  switch (r) {
    case "mois":
      return { du: `${a}-${pad(m)}-01`, au: fin(a, m) };
    case "moisPrecedent": {
      const [pa, pm] = m === 1 ? [a - 1, 12] : [a, m - 1];
      return { du: `${pa}-${pad(pm)}-01`, au: fin(pa, pm) };
    }
    case "annee":
      return { du: `${a}-01-01`, au: `${a}-12-31` };
    case "anneePrecedente":
      return { du: `${a - 1}-01-01`, au: `${a - 1}-12-31` };
    default:
      return actuelle;
  }
}

const RACCOURCIS: [Raccourci, string][] = [
  ["mois", "Ce mois"],
  ["moisPrecedent", "Mois dernier"],
  ["annee", "Cette année"],
  ["anneePrecedente", "Année dernière"],
  ["perso", "Autre période"],
];

export function RapportsPage() {
  const { db, info } = useStore();
  const toast = useToast();
  const navigate = useNavigate();
  const [raccourci, setRaccourci] = useState<Raccourci>("mois");
  const [periode, setPeriode] = useState<Periode>(() => periodePour("mois", { du: today(), au: today() }));
  const [export_, setExport] = useState(false);
  const r = useMemo(() => calculerRapport(db, periode), [db, periode]);
  const tauxMarge = r.ventesPieces > 0 ? Math.round((r.margePieces / r.ventesPieces) * 100) : null;

  async function exporter() {
    setExport(true);
    try {
      const buf = await writeXlsxFile(feuillesExcel(db, r) as never).toArrayBuffer();
      const nom = `Rapport_${periode.du}_au_${periode.au}.xlsx`;
      await backend.saveDocument("Exports", nom, new Uint8Array(buf));
      toast.success(`Fichier Excel créé : ${nom}`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setExport(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Rapports"
        description={`Chiffres de ${info.shopName} sur la période choisie. Les factures annulées ne comptent pas.`}
        actions={
          <Button onClick={exporter} disabled={export_}>
            {export_ ? <Loader2 className="animate-spin" /> : <FileSpreadsheet />} Exporter vers Excel
          </Button>
        }
      />

      <Card className="mb-6">
        <CardBody className="flex flex-wrap items-end gap-3">
          <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
            {RACCOURCIS.map(([id, label]) => (
              <button
                key={id}
                onClick={() => {
                  setRaccourci(id);
                  setPeriode(periodePour(id, periode));
                }}
                className={cn("cursor-pointer rounded-md px-3 py-1.5 text-sm", raccourci === id ? "bg-white font-medium text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900")}
              >
                {label}
              </button>
            ))}
          </div>
          <Field label="Du">
            <Input
              type="date"
              value={periode.du}
              onChange={(e) => {
                setRaccourci("perso");
                if (e.target.value) setPeriode({ ...periode, du: e.target.value });
              }}
            />
          </Field>
          <Field label="Au">
            <Input
              type="date"
              value={periode.au}
              onChange={(e) => {
                setRaccourci("perso");
                if (e.target.value) setPeriode({ ...periode, au: e.target.value });
              }}
            />
          </Field>
        </CardBody>
      </Card>

      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-3 2xl:grid-cols-6">
        <Chiffre icon={<Receipt />} label="Chiffre d'affaires TTC" value={dinars(r.totalTTC)} sub={`${r.nbFactures} facture${r.nbFactures > 1 ? "s" : ""} · HT ${dinars(r.totalHT)}`} />
        <Chiffre icon={<Banknote />} label="TVA facturée" value={dinars(r.tva)} />
        <Chiffre icon={<Wallet />} label="Encaissé" value={dinars(r.encaisse)} sub="Paiements reçus sur la période" />
        <Chiffre icon={<HandCoins />} label="Reste à encaisser" value={dinars(r.resteDu)} sub="Sur les factures de la période" tone={r.resteDu > 0 ? "amber" : undefined} />
        <Chiffre
          icon={<TrendingUp />}
          label="Marge sur les pièces"
          value={dinars(r.margePieces)}
          sub={tauxMarge === null ? "Aucune pièce vendue" : `${tauxMarge} % des ventes de pièces`}
          tone={r.margePieces < 0 ? "red" : "green"}
        />
        <Chiffre icon={<ShoppingCart />} label="Achats fournisseurs" value={dinars(r.achats)} />
      </div>

      <div className="grid grid-cols-1 gap-6 2xl:grid-cols-2">
        <Card>
          <CardHeader title="Mois par mois" description={`Prestations ${dinars(r.ventesServices)} et pièces ${dinars(r.ventesPieces)} (HT) sur la période.`} />
          {r.parMois.length === 0 ? (
            <Vide />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Mois</Th>
                  <Th className="text-right">Factures</Th>
                  <Th className="text-right">Total HT</Th>
                  <Th className="text-right">Total TTC</Th>
                  <Th className="text-right">Encaissé</Th>
                  <Th className="text-right">Achats</Th>
                </tr>
              </thead>
              <tbody>
                {r.parMois.map((m) => (
                  <Tr key={m.mois}>
                    <Td className="font-medium text-slate-900 capitalize">{libelleMois(m.mois)}</Td>
                    <Td className="text-right">{m.factures}</Td>
                    <Td className="text-right">{dinars(m.totalHT)}</Td>
                    <Td className="text-right">{dinars(m.totalTTC)}</Td>
                    <Td className="text-right">{dinars(m.encaisse)}</Td>
                    <Td className="text-right">{dinars(m.achats)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <Card>
          <CardHeader title="Factures non payées" description="Toutes dates confondues." />
          {r.impayes.length === 0 ? (
            <Vide texte="Tout est payé." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>N°</Th>
                  <Th>Date</Th>
                  <Th>Client</Th>
                  <Th className="text-right">Reste à payer</Th>
                </tr>
              </thead>
              <tbody>
                {r.impayes.slice(0, 12).map(({ facture: f, reste }) => (
                  <Tr key={f.id} onClick={() => navigate(`/factures/${f.id}`)}>
                    <Td className="font-medium text-slate-900">{f.numero}</Td>
                    <Td>{dateFr(f.date)}</Td>
                    <Td>
                      {f.client.nom} <span className="text-slate-400">{f.client.telephone}</span>
                    </Td>
                    <Td className="text-right font-medium text-amber-700">{dinars(reste)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
          {r.impayes.length > 12 && <p className="p-4 text-xs text-slate-500">Et {r.impayes.length - 12} autres, toutes dans l'export Excel.</p>}
        </Card>

        <Classement titre="Prestations les plus vendues" rows={r.topPrestations} />
        <Classement titre="Pièces les plus vendues" rows={r.topPieces} />

        <Card>
          <CardHeader title="Achats par fournisseur" />
          {r.achatsParFournisseur.length === 0 ? (
            <Vide />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Fournisseur</Th>
                  <Th className="text-right">Achats</Th>
                  <Th className="text-right">Total</Th>
                </tr>
              </thead>
              <tbody>
                {r.achatsParFournisseur.map((a) => (
                  <Tr key={a.fournisseur}>
                    <Td className="font-medium text-slate-900">{a.fournisseur}</Td>
                    <Td className="text-right">{a.nombre}</Td>
                    <Td className="text-right">{dinars(a.total)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>
      <p className="mt-4 text-xs text-slate-500">
        La marge sur les pièces utilise le prix d'achat enregistré au moment de chaque facture. Pour les factures plus anciennes que cette version, c'est le prix d'achat actuel de la pièce.
      </p>
    </>
  );
}

function Chiffre({ icon, label, value, sub, tone }: { icon: ReactNode; label: string; value: string; sub?: string; tone?: "green" | "amber" | "red" }) {
  return (
    <Card>
      <CardBody>
        <div className="flex items-center gap-2 text-sm text-slate-500 [&_svg]:size-4">
          {icon}
          {label}
        </div>
        <p className={cn("mt-2 text-2xl font-bold text-slate-900", tone === "green" && "text-emerald-700", tone === "amber" && "text-amber-700", tone === "red" && "text-red-700")}>{value}</p>
        {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
      </CardBody>
    </Card>
  );
}

function Classement({ titre, rows }: { titre: string; rows: LigneClassement[] }) {
  return (
    <Card>
      <CardHeader title={titre} description="Sur la période, classées par chiffre HT." />
      {rows.length === 0 ? (
        <Vide />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Désignation</Th>
              <Th className="text-right">Quantité</Th>
              <Th className="text-right">Chiffre HT</Th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 10).map((l) => (
              <Tr key={l.designation}>
                <Td className="font-medium text-slate-900">{l.designation}</Td>
                <Td className="text-right">{l.quantite}</Td>
                <Td className="text-right">{dinars(l.chiffre)}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}

function Vide({ texte = "Rien sur cette période." }: { texte?: string }) {
  return <p className="p-6 text-center text-sm text-slate-500">{texte}</p>;
}
