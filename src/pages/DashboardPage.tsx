import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { NouvelleInterventionDialog } from "./AtelierPage";
import { AlertTriangle, Banknote, FilePlus2, FileText, Hammer, Users, Wrench } from "lucide-react";
import { useStore } from "../lib/store";
import { montantPaye, resteAPayer, stockBas } from "../lib/billing";
import type { Facture } from "../lib/types";
import { dateFr, dinars } from "../lib/format";
import { today } from "../lib/utils";
import { PageHeader } from "../components/Layout";
import { Badge, Card, CardBody, CardHeader } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Table, Td, Th, Tr } from "../components/ui/table";
import { EmptyState } from "../components/common";

function Stat({ label, value, sub, icon }: { label: string; value: string; sub?: string; icon: React.ReactNode }) {
  return (
    <Card>
      <CardBody className="flex items-start justify-between">
        <div>
          <p className="text-sm text-slate-500">{label}</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
          {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
        </div>
        <div className="flex size-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700 [&_svg]:size-5">{icon}</div>
      </CardBody>
    </Card>
  );
}

export function DashboardPage() {
  const { db } = useStore();
  const navigate = useNavigate();
  const mois = today().slice(0, 7);
  const valides = db.factures.filter((f) => !f.annulee);
  const duMois = valides.filter((f) => f.date.startsWith(mois));
  const ca = duMois.reduce((s, f) => s + f.totaux.totalTTC, 0);
  const impayees = valides.filter((f) => resteAPayer(f) > 0);
  const alertes = db.pieces.filter(stockBas).sort((a, b) => a.quantite - b.quantite);
  const [nouvelleIntervention, setNouvelleIntervention] = useState(false);
  const auGarage = db.interventions.filter((i) => i.statut !== "livre");
  const prets = auGarage.filter((i) => i.statut === "pret").length;
  const dernieres = [...db.factures].sort((a, b) => b.creeLe.localeCompare(a.creeLe) || b.numero.localeCompare(a.numero)).slice(0, 5);

  return (
    <>
      <PageHeader
        title="Tableau de bord"
        description="Vue d'ensemble de l'atelier"
        actions={
          <>
            <Button variant="outline" onClick={() => navigate("/factures/nouvelle")} title="Vente au comptoir, sans passer par l'atelier">
              <FilePlus2 /> Facture directe
            </Button>
            <Button onClick={() => setNouvelleIntervention(true)}>
              <Wrench /> Nouvelle intervention
            </Button>
          </>
        }
      />
      <div className="mb-6 grid grid-cols-4 gap-4">
        <Stat label="Chiffre d'affaires du mois" value={dinars(ca)} sub={`${duMois.length} facture(s)`} icon={<Banknote />} />
        <Stat
          label="Factures non payées"
          value={String(impayees.length)}
          sub={`${dinars(impayees.reduce((s, f) => s + resteAPayer(f), 0))} à encaisser`}
          icon={<FileText />}
        />
        <Link to="/atelier">
          <Stat label="Véhicules au garage" value={String(auGarage.length)} sub={prets ? `${prets} prêt(s) à livrer` : "Voir l'atelier"} icon={<Hammer />} />
        </Link>
        <Stat label="Clients" value={String(db.clients.length)} sub={`${db.vehicules.length} véhicule(s)`} icon={<Users />} />
      </div>
      <div className="grid grid-cols-2 gap-6">
        <Card>
          <CardHeader
            title="Stock bas"
            description="Pièces au niveau ou sous le seuil d'alerte"
            actions={
              <Link to="/stock" className="text-sm text-blue-700 hover:underline">
                Voir le stock
              </Link>
            }
          />
          {alertes.length === 0 ? (
            <EmptyState icon={<AlertTriangle />} title="Aucune alerte" text="Toutes les pièces sont au-dessus de leur seuil." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Pièce</Th>
                  <Th className="text-right">En stock</Th>
                  <Th className="text-right">Seuil</Th>
                </tr>
              </thead>
              <tbody>
                {alertes.slice(0, 8).map((p) => (
                  <Tr key={p.id}>
                    <Td>
                      <span className="font-medium text-slate-900">{p.designation}</span>
                      {p.reference && <span className="ml-2 text-xs text-slate-400">{p.reference}</span>}
                    </Td>
                    <Td className="text-right">
                      <Badge tone={p.quantite <= 0 ? "red" : "amber"}>{p.quantite}</Badge>
                    </Td>
                    <Td className="text-right">{p.seuilAlerte}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
        <Card>
          <CardHeader
            title="Dernières factures"
            actions={
              <Link to="/factures" className="text-sm text-blue-700 hover:underline">
                Toutes les factures
              </Link>
            }
          />
          {dernieres.length === 0 ? (
            <EmptyState icon={<FileText />} title="Aucune facture" text="Les factures créées apparaîtront ici." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>N°</Th>
                  <Th>Client</Th>
                  <Th className="text-right">Total</Th>
                  <Th>Statut</Th>
                </tr>
              </thead>
              <tbody>
                {dernieres.map((f) => (
                  <Tr key={f.id} onClick={() => navigate(`/factures/${f.id}`)}>
                    <Td>
                      <span className="font-medium text-slate-900">{f.numero}</span>
                      <div className="text-xs text-slate-400">{dateFr(f.date)}</div>
                    </Td>
                    <Td>{f.client.nom}</Td>
                    <Td className="text-right font-medium">{dinars(f.totaux.totalTTC)}</Td>
                    <Td>
                      <StatutFacture f={f} />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>
      <NouvelleInterventionDialog open={nouvelleIntervention} onClose={() => setNouvelleIntervention(false)} onCreated={(id) => navigate(`/atelier/${id}`)} />
    </>
  );
}

export function StatutFacture({ f }: { f: Pick<Facture, "annulee" | "payee" | "paiements" | "totaux"> }) {
  if (f.annulee) return <Badge tone="gray">Annulée</Badge>;
  if (f.payee) return <Badge tone="green">Payée</Badge>;
  return montantPaye(f) > 0 ? <Badge tone="blue">Acompte</Badge> : <Badge tone="amber">Non payée</Badge>;
}
