import { useMemo, useState } from "react";
import { MarqueLogo } from "../components/MarqueLogo";
import { useNavigate } from "react-router-dom";
import { Car, Plus } from "lucide-react";
import { useStore } from "../lib/store";
import { entier } from "../lib/format";
import { matches } from "../lib/utils";
import { PageHeader } from "../components/Layout";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Table, Td, Th, Tr } from "../components/ui/table";
import { EmptyState, SearchInput } from "../components/common";
import { VehiculeDialog } from "../components/forms";

export function VehiculesPage() {
  const { db } = useStore();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);

  const rows = useMemo(
    () =>
      db.vehicules
        .map((v) => ({ v, client: db.clients.find((c) => c.id === v.clientId) }))
        .filter(({ v, client }) => matches(q, v.immatriculation, v.marque, v.modele, v.vin, client?.nom, v.ancienProprietaire))
        .sort((a, b) => a.v.immatriculation.localeCompare(b.v.immatriculation)),
    [db, q],
  );

  return (
    <>
      <PageHeader
        title="Véhicules"
        description={`${db.vehicules.length} véhicule(s)`}
        actions={
          <Button onClick={() => setOpen(true)} disabled={db.clients.length === 0} title={db.clients.length === 0 ? "Ajoutez d'abord un client" : undefined}>
            <Plus /> Nouveau véhicule
          </Button>
        }
      />
      <Card>
        <div className="border-b border-slate-100 p-4">
          <SearchInput value={q} onChange={setQ} placeholder="Immatriculation, marque, client…" />
        </div>
        {rows.length === 0 ? (
          <EmptyState
            icon={<Car />}
            title={q ? "Aucun résultat" : "Aucun véhicule"}
            text={db.clients.length === 0 ? "Ajoutez d'abord un client, puis ses véhicules." : undefined}
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Immatriculation</Th>
                <Th>Marque / modèle</Th>
                <Th>Année</Th>
                <Th>Propriétaire</Th>
                <Th className="text-right">Kilométrage</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ v, client }) => (
                <Tr key={v.id} onClick={() => navigate(`/vehicules/${v.id}`)}>
                  <Td className="font-mono font-medium text-slate-900">{v.immatriculation}</Td>
                  <Td>
                    <span className="flex items-center gap-2">
                      <MarqueLogo marque={v.marque} size="sm" />
                      {v.marque} {v.modele}
                    </span>
                  </Td>
                  <Td>{v.annee}</Td>
                  <Td>{client?.nom ?? (v.ancienProprietaire ? <span className="text-slate-400">{v.ancienProprietaire} (supprimé)</span> : "—")}</Td>
                  <Td className="text-right">{v.kilometrage !== null ? `${entier(v.kilometrage)} km` : ""}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <VehiculeDialog open={open} onClose={() => setOpen(false)} onSaved={(v) => navigate(`/vehicules/${v.id}`)} />
    </>
  );
}
