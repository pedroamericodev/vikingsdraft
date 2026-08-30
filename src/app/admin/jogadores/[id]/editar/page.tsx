import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/page-header";
import { PlayerForm } from "@/components/players/player-form";
import { EMPTY_PLAYER_FORM, type PlayerFormInput } from "@/domain/player-input";
import { getRegistrationForEdit } from "@/server/services/players";

export const metadata = { title: "Editar jogador" };

export default async function EditPlayerPage(props: PageProps<"/admin/jogadores/[id]/editar">) {
  const { id } = await props.params;
  const reg = await getRegistrationForEdit(id);
  if (!reg) notFound();

  const p = reg.player;
  const defaults: PlayerFormInput = {
    ...EMPTY_PLAYER_FORM,
    name: p.name ?? "",
    nickname: p.nickname,
    discord: p.discord ?? "",
    whatsapp: p.whatsapp ?? "",
    birthDate: p.birthDate ? p.birthDate.toISOString().slice(0, 10) : "",
    city: p.city ?? "",
    state: p.state ?? "",
    eaId: p.eaId ?? "",
    platform: (p.platform as PlayerFormInput["platform"]) ?? "",
    primaryPosition: reg.primaryPosition as PlayerFormInput["primaryPosition"],
    secondaryPosition: (reg.secondaryPosition as PlayerFormInput["secondaryPosition"]) ?? "",
    tertiaryPosition: (reg.tertiaryPosition as PlayerFormInput["tertiaryPosition"]) ?? "",
    preferredFoot: (reg.preferredFoot as PlayerFormInput["preferredFoot"]) ?? "",
    competitiveExperience: reg.competitiveExperience ?? "",
    previousTeams: reg.previousTeams ?? "",
    leaguesPlayed: reg.leaguesPlayed ?? "",
    achievements: reg.achievements ?? "",
    availability: reg.availability ?? "",
    registrationSource: (reg.registrationSource as PlayerFormInput["registrationSource"]) ?? "ADMIN",
    notes: p.notes ?? "",
  };

  return (
    <>
      <PageHeader eyebrow="Editar" title={p.nickname} />
      <PlayerForm mode="edit" registrationId={reg.id} playerId={p.id} defaultValues={defaults} />
    </>
  );
}
