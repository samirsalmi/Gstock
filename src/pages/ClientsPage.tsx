import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { UserPlus, Users } from "lucide-react";
import { useStore } from "../lib/store";
import { dateFr } from "../lib/format";
import { matches } from "../lib/utils";
import { PageHeader } from "../components/Layout";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Table, Td, Th, Tr } from "../components/ui/table";
import { EmptyState, SearchInput } from "../components/common";
import { ClientDialog } from "../components/forms";

export function ClientsPage() {
  const { db } = useStore();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);

  const rows = useMemo(() => {
    return db.clients
      .filter((c) => {
        const plaques = db.vehicules.filter((v) => v.clientId === c.id).map((v) => v.immatriculation);
        return matches(q, c.nom, c.telephone, ...plaques);
      })
      .map((c) => {
        const factures = db.factures.filter((f) => f.clientId === c.id && !f.annulee);
        const derniere = factures.map((f) => f.date).sort().pop();
        return { c, nbVehicules: db.vehicules.filter((v) => v.clientId === c.id).length, nbFactures: factures.length, derniere };
      })
      .sort((a, b) => a.c.nom.localeCompare(b.c.nom, "fr"));
  }, [db, q]);

  return (
    <>
      <PageHeader
        title="Clients"
        description={`${db.clients.length} client(s)`}
        actions={
          <Button onClick={() => setOpen(true)}>
            <UserPlus /> Nouveau client
          </Button>
        }
      />
      <Card>
        <div className="border-b border-slate-100 p-4">
          <SearchInput value={q} onChange={setQ} placeholder="Nom, téléphone ou immatriculation…" />
        </div>
        {rows.length === 0 ? (
          <EmptyState
            icon={<Users />}
            title={q ? "Aucun résultat" : "Aucun client"}
            text={q ? "Essayez une autre recherche." : "Ajoutez votre premier client."}
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Nom</Th>
                <Th>Téléphone</Th>
                <Th className="text-right">Véhicules</Th>
                <Th className="text-right">Factures</Th>
                <Th>Dernière visite</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ c, nbVehicules, nbFactures, derniere }) => (
                <Tr key={c.id} onClick={() => navigate(`/clients/${c.id}`)}>
                  <Td className="font-medium text-slate-900">{c.nom}</Td>
                  <Td>{c.telephone}</Td>
                  <Td className="text-right">{nbVehicules}</Td>
                  <Td className="text-right">{nbFactures}</Td>
                  <Td>{dateFr(derniere)}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <ClientDialog open={open} onClose={() => setOpen(false)} onSaved={(c) => navigate(`/clients/${c.id}`)} />
    </>
  );
}
