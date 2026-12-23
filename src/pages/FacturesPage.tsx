import { useMemo, useState } from "react";
import { resteAPayer } from "../lib/billing";
import { useNavigate } from "react-router-dom";
import { FilePlus2, FileText } from "lucide-react";
import { useStore } from "../lib/store";
import { dateFr, dinars } from "../lib/format";
import { matches } from "../lib/utils";
import { PageHeader } from "../components/Layout";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input, Select } from "../components/ui/input";
import { Table, Td, Th, Tr } from "../components/ui/table";
import { EmptyState, SearchInput } from "../components/common";
import { StatutFacture } from "./DashboardPage";

export function FacturesPage() {
  const { db } = useStore();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [statut, setStatut] = useState("");
  const [mois, setMois] = useState("");

  const rows = useMemo(
    () =>
      db.factures
        .filter((f) => matches(q, f.numero, f.client.nom, f.client.telephone, f.vehicule?.immatriculation))
        .filter((f) => !mois || f.date.startsWith(mois))
        .filter((f) => {
          if (statut === "payee") return !f.annulee && f.payee;
          if (statut === "non_payee") return resteAPayer(f) > 0;
          if (statut === "annulee") return f.annulee;
          return true;
        })
        .sort((a, b) => b.numero.localeCompare(a.numero)),
    [db.factures, q, statut, mois],
  );
  const total = rows.filter((f) => !f.annulee).reduce((s, f) => s + f.totaux.totalTTC, 0);

  return (
    <>
      <PageHeader
        title="Factures"
        description={`${rows.length} facture(s) · ${dinars(total)}`}
        actions={
          <Button onClick={() => navigate("/factures/nouvelle")} disabled={db.clients.length === 0}>
            <FilePlus2 /> Nouvelle facture
          </Button>
        }
      />
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
          <SearchInput value={q} onChange={setQ} placeholder="N°, client, immatriculation…" />
          <Select value={statut} onChange={(e) => setStatut(e.target.value)} className="w-44">
            <option value="">Tous les statuts</option>
            <option value="payee">Payées</option>
            <option value="non_payee">Non payées ou acompte</option>
            <option value="annulee">Annulées</option>
          </Select>
          <Input type="month" value={mois} onChange={(e) => setMois(e.target.value)} className="w-44" />
        </div>
        {rows.length === 0 ? (
          <EmptyState
            icon={<FileText />}
            title={db.factures.length ? "Aucun résultat" : "Aucune facture"}
            text={db.clients.length === 0 ? "Ajoutez d'abord un client pour pouvoir facturer." : undefined}
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>N°</Th>
                <Th>Date</Th>
                <Th>Client</Th>
                <Th>Véhicule</Th>
                <Th className="text-right">Total</Th>
                <Th>Statut</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((f) => (
                <Tr key={f.id} onClick={() => navigate(`/factures/${f.id}`)}>
                  <Td className="font-medium text-slate-900">{f.numero}</Td>
                  <Td>{dateFr(f.date)}</Td>
                  <Td>{f.client.nom}</Td>
                  <Td className="font-mono text-xs">{f.vehicule?.immatriculation ?? "—"}</Td>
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
    </>
  );
}
