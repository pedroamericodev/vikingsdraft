"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormSection, NativeSelect } from "./field";
import { POSITIONS, POSITION_LABELS } from "@/domain/positions";
import { FEET, FOOT_LABELS, PLATFORMS, REGISTRATION_SOURCES, REGISTRATION_SOURCE_LABELS } from "@/domain/statuses";
import { DUPLICATE_REASON_LABELS } from "@/domain/duplicates";
import { playerFormSchema, type PlayerFormInput, type PlayerFormValues } from "@/domain/player-input";
import type { DuplicateReport } from "@/server/services/players";
import { checkDuplicatesAction, createPlayerAction, updatePlayerAction } from "@/server/actions/players";

type Props =
  | { mode: "create"; defaultValues: PlayerFormInput }
  | { mode: "edit"; registrationId: string; playerId: string; defaultValues: PlayerFormInput };

export function PlayerForm(props: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [duplicates, setDuplicates] = useState<DuplicateReport[] | null>(null);
  const [allowDuplicate, setAllowDuplicate] = useState(false);

  const form = useForm<PlayerFormInput, unknown, PlayerFormValues>({
    resolver: zodResolver(playerFormSchema),
    defaultValues: props.defaultValues,
  });
  const { register, handleSubmit, formState } = form;
  const errors = formState.errors;

  const onSubmit = (values: PlayerFormValues) => {
    startTransition(async () => {
      const dupRes = await checkDuplicatesAction(
        { nickname: values.nickname, discord: values.discord, eaId: values.eaId },
        props.mode === "edit" ? props.playerId : undefined,
      );
      if (!dupRes.ok) {
        toast.error(dupRes.error);
        return;
      }
      const found = dupRes.data;
      if (found.length > 0 && !allowDuplicate) {
        setDuplicates(found);
        toast.warning("Possível duplicidade. Revise antes de salvar.");
        return;
      }

      const res =
        props.mode === "create"
          ? await createPlayerAction(values, { allowDuplicate })
          : await updatePlayerAction(props.registrationId, values);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(props.mode === "create" ? "Jogador cadastrado." : "Cadastro atualizado.");
      router.push(`/admin/jogadores/${res.data.id}`);
    });
  };

  const positionOptions = (
    <>
      <option value="">—</option>
      {POSITIONS.map((p) => (
        <option key={p} value={p}>
          {POSITION_LABELS[p]}
        </option>
      ))}
    </>
  );

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex max-w-3xl flex-col gap-7" noValidate>
      <FormSection title="Dados pessoais">
        <Field label="Nickname" htmlFor="nickname" required error={errors.nickname?.message}>
          <Input id="nickname" autoComplete="off" aria-invalid={!!errors.nickname} {...register("nickname")} />
        </Field>
        <Field label="Discord" htmlFor="discord" error={errors.discord?.message}>
          <Input id="discord" autoComplete="off" aria-invalid={!!errors.discord} {...register("discord")} />
        </Field>
        <Field label="Nome" htmlFor="name" error={errors.name?.message}>
          <Input id="name" autoComplete="off" {...register("name")} />
        </Field>
        <Field label="WhatsApp" htmlFor="whatsapp" error={errors.whatsapp?.message}>
          <Input id="whatsapp" inputMode="tel" autoComplete="off" {...register("whatsapp")} />
        </Field>
        <Field label="Data de nascimento" htmlFor="birthDate" error={errors.birthDate?.message}>
          <Input id="birthDate" type="date" className="scheme-dark" {...register("birthDate")} />
        </Field>
        <div className="grid grid-cols-[1fr_72px] gap-3">
          <Field label="Cidade" htmlFor="city" error={errors.city?.message}>
            <Input id="city" autoComplete="off" {...register("city")} />
          </Field>
          <Field label="UF" htmlFor="state" error={errors.state?.message}>
            <Input id="state" maxLength={2} className="uppercase" autoComplete="off" {...register("state")} />
          </Field>
        </div>
      </FormSection>

      <FormSection title="EA FC">
        <Field label="EA ID" htmlFor="eaId" error={errors.eaId?.message}>
          <Input id="eaId" autoComplete="off" {...register("eaId")} />
        </Field>
        <Field label="Plataforma" htmlFor="platform" error={errors.platform?.message}>
          <NativeSelect id="platform" {...register("platform")}>
            <option value="">—</option>
            {PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Posição primária" htmlFor="primaryPosition" required error={errors.primaryPosition?.message}>
          <NativeSelect id="primaryPosition" aria-invalid={!!errors.primaryPosition} {...register("primaryPosition")}>
            {positionOptions}
          </NativeSelect>
        </Field>
        <Field label="Pé" htmlFor="preferredFoot" error={errors.preferredFoot?.message}>
          <NativeSelect id="preferredFoot" {...register("preferredFoot")}>
            <option value="">—</option>
            {FEET.map((f) => (
              <option key={f} value={f}>
                {FOOT_LABELS[f]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Posição secundária" htmlFor="secondaryPosition" error={errors.secondaryPosition?.message}>
          <NativeSelect id="secondaryPosition" aria-invalid={!!errors.secondaryPosition} {...register("secondaryPosition")}>
            {positionOptions}
          </NativeSelect>
        </Field>
        <Field label="Posição terciária" htmlFor="tertiaryPosition" error={errors.tertiaryPosition?.message}>
          <NativeSelect id="tertiaryPosition" aria-invalid={!!errors.tertiaryPosition} {...register("tertiaryPosition")}>
            {positionOptions}
          </NativeSelect>
        </Field>
      </FormSection>

      <FormSection title="Experiência">
        <Field label="Experiência competitiva" htmlFor="competitiveExperience" className="sm:col-span-2" error={errors.competitiveExperience?.message}>
          <Textarea id="competitiveExperience" className="min-h-14" {...register("competitiveExperience")} />
        </Field>
        <Field label="Times anteriores" htmlFor="previousTeams" error={errors.previousTeams?.message}>
          <Textarea id="previousTeams" className="min-h-12" {...register("previousTeams")} />
        </Field>
        <Field label="Ligas" htmlFor="leaguesPlayed" error={errors.leaguesPlayed?.message}>
          <Textarea id="leaguesPlayed" className="min-h-12" {...register("leaguesPlayed")} />
        </Field>
        <Field label="Conquistas" htmlFor="achievements" error={errors.achievements?.message}>
          <Textarea id="achievements" className="min-h-12" {...register("achievements")} />
        </Field>
        <Field label="Disponibilidade" htmlFor="availability" error={errors.availability?.message} hint="dias/horários que consegue jogar">
          <Textarea id="availability" className="min-h-12" {...register("availability")} />
        </Field>
      </FormSection>

      <FormSection title="Admin">
        <Field label="Origem" htmlFor="registrationSource" error={errors.registrationSource?.message}>
          <NativeSelect id="registrationSource" {...register("registrationSource")}>
            {REGISTRATION_SOURCES.map((s) => (
              <option key={s} value={s}>
                {REGISTRATION_SOURCE_LABELS[s]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Observação" htmlFor="notes" className="sm:col-span-2" error={errors.notes?.message} hint="fica no cadastro do jogador (Player.notes)">
          <Textarea id="notes" className="min-h-14" {...register("notes")} />
        </Field>
      </FormSection>

      {duplicates && duplicates.length > 0 ? (
        <div className="border border-warn/50 bg-warn/10 p-4 text-sm">
          <div className="vl-eyebrow text-warn">Possível duplicidade</div>
          <ul className="mt-2 flex flex-col gap-1">
            {duplicates.map((d) => (
              <li key={d.playerId} className="flex flex-wrap items-center gap-2">
                {d.registrationId ? (
                  <Link href={`/admin/jogadores/${d.registrationId}`} className="font-semibold underline underline-offset-2">
                    {d.nickname}
                  </Link>
                ) : (
                  <span className="font-semibold">{d.nickname}</span>
                )}
                {d.name ? <span className="text-text-dim">({d.name})</span> : null}
                <span className="text-text-dim">· {DUPLICATE_REASON_LABELS[d.reason]}</span>
                <span className="text-xs text-text-faint">{d.inEvent ? "já inscrito neste evento" : "outro evento"}</span>
              </li>
            ))}
          </ul>
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="accent-brand"
              checked={allowDuplicate}
              onChange={(e) => setAllowDuplicate(e.target.checked)}
            />
            {props.mode === "create" ? "Cadastrar mesmo assim" : "Salvar mesmo assim"}
          </label>
        </div>
      ) : null}

      <div className="sticky bottom-0 -mx-1 flex items-center justify-end gap-2 border-t border-line bg-bg/95 px-1 py-3 backdrop-blur">
        <Link
          href={props.mode === "edit" ? `/admin/jogadores/${props.registrationId}` : "/admin/jogadores"}
          className={buttonVariants({ variant: "ghost" })}
        >
          Cancelar
        </Link>
        <Button type="submit" disabled={pending}>
          {props.mode === "create" ? "Cadastrar" : "Salvar"}
        </Button>
      </div>
    </form>
  );
}
