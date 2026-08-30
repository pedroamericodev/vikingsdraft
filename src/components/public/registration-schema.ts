import { z } from "zod";
import { POSITIONS, positionSetSchema } from "@/domain/positions";
import { FEET, PLATFORMS } from "@/domain/statuses";

/** Compartilhado entre o formulário (cliente) e a action (servidor). */

export const UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI",
  "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;

/** Select nativo devolve "" quando vazio; o servidor recebe null. */
const optionalEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess((v) => (v === "" || v === undefined ? null : v), z.enum(values).nullable());

const optionalText = (max: number) => z.string().trim().max(max, `Máximo de ${max} caracteres.`).optional();

const birthDate = z
  .string()
  .optional()
  .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Data inválida.")
  .refine((v) => {
    if (!v) return true;
    const d = new Date(v + "T00:00:00Z");
    return !Number.isNaN(d.getTime()) && d.getTime() < Date.now() && d.getUTCFullYear() > 1930;
  }, "Data de nascimento inválida.");

export const publicRegistrationSchema = z
  .object({
    name: optionalText(120),
    nickname: z.string().trim().min(2, "Informe seu nick no jogo.").max(40, "Máximo de 40 caracteres."),
    discord: z.string().trim().min(2, "Informe seu usuário do Discord.").max(64, "Máximo de 64 caracteres."),
    whatsapp: optionalText(30),
    birthDate,
    city: optionalText(80),
    state: optionalEnum(UFS),
    eaId: optionalText(60),
    platform: optionalEnum(PLATFORMS),
    preferredFoot: optionalEnum(FEET),
    primaryPosition: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z.enum(POSITIONS, { error: "Selecione sua posição principal." }),
    ),
    secondaryPosition: optionalEnum(POSITIONS),
    tertiaryPosition: optionalEnum(POSITIONS),
    competitiveExperience: optionalText(1000),
    previousTeams: optionalText(500),
    leaguesPlayed: optionalText(500),
    achievements: optionalText(500),
    availability: optionalText(500),
    acceptTerms: z.literal(true, { error: "É preciso aceitar os termos para se inscrever." }),
  })
  .superRefine((v, ctx) => {
    const set = positionSetSchema.safeParse({
      primaryPosition: v.primaryPosition,
      secondaryPosition: v.secondaryPosition,
      tertiaryPosition: v.tertiaryPosition,
    });
    if (set.success) return;
    for (const issue of set.error.issues) {
      const path = issue.message.startsWith("Terciária") ? "tertiaryPosition" : "secondaryPosition";
      ctx.addIssue({ code: "custom", message: issue.message, path: [path] });
    }
  });

export type PublicRegistrationInput = z.input<typeof publicRegistrationSchema>;
export type PublicRegistrationData = z.output<typeof publicRegistrationSchema>;
