"use client";

import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PositionStack } from "@/components/domain/position-badge";
import { POSITIONS, POSITION_LABELS } from "@/domain/positions";
import { FEET, FOOT_LABELS, PLATFORMS } from "@/domain/statuses";
import { publicRegisterAction } from "@/server/actions/public-registration";
import type { PublicRegistrationResult } from "@/server/services/public-registration";
import {
  publicRegistrationSchema,
  UFS,
  type PublicRegistrationData,
  type PublicRegistrationInput,
} from "./registration-schema";

const control =
  "h-11 w-full border border-line-strong bg-black/30 px-3 text-base text-text outline-none transition-colors focus-visible:border-brand focus-visible:ring-0 aria-invalid:border-danger";

function Field({
  label,
  htmlFor,
  required,
  error,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  error?: { message?: string };
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="vl-eyebrow block text-text-muted">
        {label}
        {required ? <span className="ml-1 text-brand">*</span> : null}
      </label>
      {children}
      {error ? (
        <p className="text-xs text-danger" role="alert">
          {error.message}
        </p>
      ) : hint ? (
        <p className="text-xs text-text-faint">{hint}</p>
      ) : null}
    </div>
  );
}

function Section({ index, title, children }: { index: string; title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-4 border-t border-line-strong pt-5">
      <legend className="flex items-baseline gap-3 font-display text-xl font-extrabold tracking-[0.02em] uppercase">
        <span className="font-mono text-[10px] tracking-[0.12em] text-brand">{index}</span>
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

function PositionSelect({
  id,
  placeholder,
  invalid,
  ...rest
}: React.ComponentProps<"select"> & { placeholder: string; invalid?: boolean }) {
  return (
    <select id={id} className={control} aria-invalid={invalid || undefined} {...rest}>
      <option value="">{placeholder}</option>
      {POSITIONS.map((p) => (
        <option key={p} value={p}>
          {POSITION_LABELS[p]}
        </option>
      ))}
    </select>
  );
}

export function RegistrationForm({ slug, eventName }: { slug: string; eventName: string }) {
  const [done, setDone] = useState<PublicRegistrationResult | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PublicRegistrationInput, unknown, PublicRegistrationData>({
    resolver: zodResolver(publicRegistrationSchema),
    defaultValues: {
      name: "",
      nickname: "",
      discord: "",
      whatsapp: "",
      birthDate: "",
      city: "",
      state: "",
      eaId: "",
      platform: "",
      preferredFoot: "",
      primaryPosition: "",
      secondaryPosition: "",
      tertiaryPosition: "",
      competitiveExperience: "",
      previousTeams: "",
      leaguesPlayed: "",
      achievements: "",
      availability: "",
    },
  });

  if (done) {
    return (
      <div className="vl-rise mt-8 border border-brand/50 bg-bg-alt/80 p-6">
        <div className="vl-eyebrow text-brand-soft">Inscrição recebida</div>
        <h2 className="mt-2 font-display text-[clamp(30px,7vw,44px)] leading-[0.9] font-extrabold uppercase">
          Valeu, <span className="text-brand">{done.nickname}</span>
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-text-dim">
          Você está inscrito em {done.eventName}. A comissão vai chamar pelo Discord com dia e horário da sua sessão de
          teste.
        </p>
        <div className="mt-4 flex items-center gap-3">
          <span className="vl-eyebrow">Posições</span>
          <PositionStack set={done.positions} />
        </div>
      </div>
    );
  }

  const onSubmit = handleSubmit(async (data) => {
    setServerError(null);
    const res = await publicRegisterAction(slug, data);
    if (!res.ok) {
      setServerError(res.error);
      toast.error(res.error);
      return;
    }
    setDone(res.data);
    window.scrollTo({ top: 0 });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="mt-8 space-y-8">
      <Section index="01" title="Identificação">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nick no jogo" htmlFor="nickname" required error={errors.nickname}>
            <Input id="nickname" className={control} autoComplete="nickname" {...register("nickname")} aria-invalid={!!errors.nickname} />
          </Field>
          <Field label="Discord" htmlFor="discord" required error={errors.discord} hint="Seu usuário, ex.: ragnar_lothbrok">
            <Input id="discord" className={control} autoCapitalize="none" {...register("discord")} aria-invalid={!!errors.discord} />
          </Field>
        </div>
        <Field label="Nome" htmlFor="name" error={errors.name}>
          <Input id="name" className={control} autoComplete="name" {...register("name")} />
        </Field>
        <Field label="WhatsApp" htmlFor="whatsapp" error={errors.whatsapp}>
          <Input id="whatsapp" className={control} type="tel" inputMode="tel" autoComplete="tel" placeholder="(21) 9 9999-9999" {...register("whatsapp")} />
        </Field>
        <Field label="Data de nascimento" htmlFor="birthDate" error={errors.birthDate}>
          <Input id="birthDate" className={control} type="date" {...register("birthDate")} aria-invalid={!!errors.birthDate} />
        </Field>
        <div className="grid grid-cols-[1fr_96px] gap-3">
          <Field label="Cidade" htmlFor="city" error={errors.city}>
            <Input id="city" className={control} autoComplete="address-level2" {...register("city")} />
          </Field>
          <Field label="UF" htmlFor="state" error={errors.state}>
            <select id="state" className={control} {...register("state")}>
              <option value="">—</option>
              {UFS.map((uf) => (
                <option key={uf} value={uf}>
                  {uf}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Section>

      <Section index="02" title="No jogo">
        <Field label="EA ID" htmlFor="eaId" error={errors.eaId} hint="ID da conta EA (usado para convite ao clube).">
          <Input id="eaId" className={control} autoCapitalize="none" {...register("eaId")} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Plataforma" htmlFor="platform" error={errors.platform}>
            <select id="platform" className={control} {...register("platform")}>
              <option value="">—</option>
              {PLATFORMS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Pé preferido" htmlFor="preferredFoot" error={errors.preferredFoot}>
            <select id="preferredFoot" className={control} {...register("preferredFoot")}>
              <option value="">—</option>
              {FEET.map((f) => (
                <option key={f} value={f}>
                  {FOOT_LABELS[f]}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Posição principal" htmlFor="primaryPosition" required error={errors.primaryPosition}>
          <PositionSelect id="primaryPosition" placeholder="Selecione" invalid={!!errors.primaryPosition} {...register("primaryPosition")} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Secundária" htmlFor="secondaryPosition" error={errors.secondaryPosition}>
            <PositionSelect id="secondaryPosition" placeholder="—" invalid={!!errors.secondaryPosition} {...register("secondaryPosition")} />
          </Field>
          <Field label="Terciária" htmlFor="tertiaryPosition" error={errors.tertiaryPosition}>
            <PositionSelect id="tertiaryPosition" placeholder="—" invalid={!!errors.tertiaryPosition} {...register("tertiaryPosition")} />
          </Field>
        </div>
      </Section>

      <Section index="03" title="Experiência">
        <Field label="Experiência competitiva" htmlFor="competitiveExperience" error={errors.competitiveExperience}>
          <Textarea id="competitiveExperience" className="border-line-strong bg-black/30 text-base focus-visible:border-brand focus-visible:ring-0" rows={3} placeholder="Há quanto tempo joga Pro Clubs, em que nível..." {...register("competitiveExperience")} />
        </Field>
        <Field label="Times anteriores" htmlFor="previousTeams" error={errors.previousTeams}>
          <Input id="previousTeams" className={control} {...register("previousTeams")} />
        </Field>
        <Field label="Ligas que já disputou" htmlFor="leaguesPlayed" error={errors.leaguesPlayed}>
          <Input id="leaguesPlayed" className={control} {...register("leaguesPlayed")} />
        </Field>
        <Field label="Conquistas" htmlFor="achievements" error={errors.achievements}>
          <Input id="achievements" className={control} {...register("achievements")} />
        </Field>
        <Field label="Disponibilidade" htmlFor="availability" error={errors.availability} hint="Dias e horários em que consegue jogar.">
          <Input id="availability" className={control} placeholder="Seg a sex, 21h às 23h" {...register("availability")} />
        </Field>
      </Section>

      <div className="border-t border-line-strong pt-5">
        <label className="flex items-start gap-3 text-sm leading-relaxed text-text-muted">
          <input
            type="checkbox"
            className="mt-1 size-4 flex-none accent-brand"
            aria-invalid={!!errors.acceptTerms}
            {...register("acceptTerms")}
          />
          <span>
            Confirmo que os dados são verdadeiros e aceito as regras da peneira da Vikings League, incluindo o uso do meu
            nick e posições para montagem dos times de teste.
          </span>
        </label>
        {errors.acceptTerms ? (
          <p className="mt-1.5 text-xs text-danger" role="alert">
            {errors.acceptTerms.message}
          </p>
        ) : null}
      </div>

      {serverError ? (
        <p className="border border-danger/50 bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">
          {serverError}
        </p>
      ) : null}

      <Button type="submit" size="lg" className="h-12 w-full text-base font-semibold tracking-[0.06em] uppercase" disabled={isSubmitting}>
        {isSubmitting ? "Enviando..." : `Confirmar inscrição em ${eventName}`}
      </Button>
    </form>
  );
}
