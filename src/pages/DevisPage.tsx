import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FilePlus2, FileSignature } from "lucide-react";
import { useStore } from "../lib/store";
import { ajouterDuree, dateFr, dinars } from "../lib/format";
import { matches, today } from "../lib/utils";
import type { Devis } from "../lib/types";
import { PageHeader } from "../components/Layout";
import { Badge, Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Select } from "../components/ui/input";
import { Table, Td, Th, Tr } from "../components/ui/table";
import { EmptyState, SearchInput } from "../components/common";

export function StatutDevis({ dv }: { dv: Devis }) {
  if (dv.statut === "accepte") return <Badge tone="green">Accepté</Badge>;
  if (dv.statut === "refuse") return <Badge tone="gray">Refusé</Badge>;
  if (ajouterDuree(dv.date, dv.validiteJours, "jours") < today()) return <Badge tone="red">Expiré</Badge>;
  return <Badge tone="amber">En attente</Badge>;
}

export function DevisPage() {
  const { db } = useStore();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [statut, setStatut] = useState("");

  const rows = useMemo(
    () =>
      db.devis
        .filter((d) => matches(q, d.numero, d.client.nom, d.client.telephone, d.vehicule?.immatriculation))
        .filter((d) => !statut || d.statut === statut)
        .sort((a, b) => b.numero.localeCompare(a.numero)),
    [db.devis, q, statut],
  );

  return (
    <>
      <PageHeader
        title="Devis"
        description={`${rows.length} devis`}
        actions={
          <Button onClick={() => navigate("/devis/nouveau")} disabled={db.clients.length === 0}>
            <FilePlus2 /> Nouveau devis
          </Button>
        }
      />
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
          <SearchInput value={q} onChange={setQ} placeholder="N°, client, immatriculation…" />
          <Select value={statut} onChange={(e) => setStatut(e.target.value)} className="w-44">
            <option value="">Tous les statuts</option>
            <option value="en_attente">En attente</option>
            <option value="accepte">Acceptés</option>
            <option value="refuse">Refusés</option>
          </Select>
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={<FileSignature />} title={db.devis.length ? "Aucun résultat" : "Aucun devis"} text="Un devis se transforme en facture en un clic quand le client accepte." />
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
              {rows.map((d) => (
                <Tr key={d.id} onClick={() => navigate(`/devis/${d.id}`)}>
                  <Td className="font-medium text-slate-900">{d.numero}</Td>
                  <Td>{dateFr(d.date)}</Td>
                  <Td>{d.client.nom}</Td>
                  <Td className="font-mono text-xs">{d.vehicule?.immatriculation ?? "—"}</Td>
                  <Td className="text-right font-medium">{dinars(d.totaux.totalTTC)}</Td>
                  <Td>
                    <StatutDevis dv={d} />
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
