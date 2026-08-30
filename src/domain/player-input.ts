import { z } from "zod";
import { POSITIONS, positionSchema, validatePositionSet, type Position } from "./positions";
import { FEET, PLATFORMS, REGISTRATION_SOURCES, type Foot, type Platform, type RegistrationSource } from "./statuses";

const optionalText = (max: number) => z.string().trim().max(max, `Máximo de ${max} caracteres.`).default("");
const optionalPosition = z.enum([...POSITIONS, ""]).default("");

/**
 * Schema do formulário de cadastro/edição. Campos opcionais ficam como "" no
 * form (select/input nativos) e viram null em toRegistrationInput.
 */
export const playerFormSchema = z
  .object({
    name: optionalText(120),
    nickname: z.string().trim().min(2, "Nickname é obrigatório.").max(60, "Máximo de 60 caracteres."),
    // Opcional no admin: a base importada não tem Discord. O form público exige.
    discord: optionalText(60),
    whatsapp: optionalText(30),
    birthDate: z
      .string()
      .trim()
      .regex(/^(\d{4}-\d{2}-\d{2})?$/, "Data inválida.")
      .default(""),
    city: optionalText(80),
    state: optionalText(2).transform((v) => v.toUpperCase()),
    eaId: optionalText(60),
    platform: z.enum([...PLATFORMS, ""]).default(""),
    primaryPosition: positionSchema.or(z.literal("")).refine((v) => v !== "", "Posição primária é obrigatória."),
    secondaryPosition: optionalPosition,
    tertiaryPosition: optionalPosition,
    preferredFoot: z.enum([...FEET, ""]).default(""),
    competitiveExperience: optionalText(2000),
    previousTeams: optionalText(2000),
    leaguesPlayed: optionalText(2000),
    achievements: optionalText(2000),
    availability: optionalText(1000),
    registrationSource: z.enum(REGISTRATION_SOURCES).default("ADMIN"),
    notes: optionalText(4000),
  })
  .superRefine((v, ctx) => {
    if (!v.primaryPosition) return;
    const errors = validatePositionSet({
      primaryPosition: v.primaryPosition,
      secondaryPosition: v.secondaryPosition || null,
      tertiaryPosition: v.tertiaryPosition || null,
    });
    for (const message of errors) {
      const path = message.startsWith("Terciária") ? "tertiaryPosition" : "secondaryPosition";
      ctx.addIssue({ code: "custom", message, path: [path] });
    }
  });

export type PlayerFormInput = z.input<typeof playerFormSchema>;
export type PlayerFormValues = z.output<typeof playerFormSchema>;

export type PlayerRegistrationInput = {
  name: string | null;
  nickname: string;
  discord: string | null;
  whatsapp: string | null;
  birthDate: Date | null;
  city: string | null;
  state: string | null;
  eaId: string | null;
  platform: Platform | null;
  primaryPosition: Position;
  secondaryPosition: Position | null;
  tertiaryPosition: Position | null;
  preferredFoot: Foot | null;
  competitiveExperience: string | null;
  previousTeams: string | null;
  leaguesPlayed: string | null;
  achievements: string | null;
  availability: string | null;
  registrationSource: RegistrationSource;
  notes: string | null;
};

const nul = (v: string): string | null => (v.length > 0 ? v : null);

export function toRegistrationInput(v: PlayerFormValues): PlayerRegistrationInput {
  return {
    name: nul(v.name),
    nickname: v.nickname,
    discord: nul(v.discord),
    whatsapp: nul(v.whatsapp),
    birthDate: v.birthDate ? new Date(`${v.birthDate}T00:00:00.000Z`) : null,
    city: nul(v.city),
    state: nul(v.state),
    eaId: nul(v.eaId),
    platform: v.platform || null,
    primaryPosition: v.primaryPosition,
    secondaryPosition: v.secondaryPosition || null,
    tertiaryPosition: v.tertiaryPosition || null,
    preferredFoot: v.preferredFoot || null,
    competitiveExperience: nul(v.competitiveExperience),
    previousTeams: nul(v.previousTeams),
    leaguesPlayed: nul(v.leaguesPlayed),
    achievements: nul(v.achievements),
    availability: nul(v.availability),
    registrationSource: v.registrationSource,
    notes: nul(v.notes),
  };
}

export const EMPTY_PLAYER_FORM: PlayerFormInput = {
  name: "",
  nickname: "",
  discord: "",
  whatsapp: "",
  birthDate: "",
  city: "",
  state: "",
  eaId: "",
  platform: "",
  primaryPosition: "",
  secondaryPosition: "",
  tertiaryPosition: "",
  preferredFoot: "",
  competitiveExperience: "",
  previousTeams: "",
  leaguesPlayed: "",
  achievements: "",
  availability: "",
  registrationSource: "ADMIN",
  notes: "",
};
