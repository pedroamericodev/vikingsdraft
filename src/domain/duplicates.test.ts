import { describe, expect, it } from "vitest";
import { findDuplicateCandidates, normalizeDiscord, normalizeNickname, type ExistingPlayerRef } from "./duplicates";

const existing: ExistingPlayerRef[] = [
  { playerId: "p1", nickname: "Joao_ST", discord: "joao#1234", eaId: "joao_ea", registrationId: "r1" },
  { playerId: "p2", nickname: "MariaGK", discord: null, eaId: "maria_ea" },
  { playerId: "p3", nickname: "Zé Bola", discord: "zebola", eaId: null },
];

describe("findDuplicateCandidates", () => {
  it("normaliza discord (@, caixa, espaço) e classifica como forte", () => {
    expect(normalizeDiscord(" @Joao#1234 ")).toBe("joao#1234");
    const m = findDuplicateCandidates({ nickname: "outro", discord: "@JOAO#1234" }, existing);
    expect(m).toEqual([
      expect.objectContaining({ playerId: "p1", registrationId: "r1", reason: "DISCORD", strength: "STRONG" }),
    ]);
  });

  it("casa por eaId quando o discord não bate", () => {
    const m = findDuplicateCandidates({ eaId: "MARIA_EA" }, existing);
    expect(m.map((x) => [x.playerId, x.reason])).toEqual([["p2", "EA_ID"]]);
  });

  it("nickname é match fraco, sem acento/espaço/caixa", () => {
    expect(normalizeNickname("Zé Bola")).toBe("zebola");
    const m = findDuplicateCandidates({ nickname: "ZEBOLA" }, existing);
    expect(m).toEqual([expect.objectContaining({ playerId: "p3", reason: "NICKNAME", strength: "WEAK" })]);
  });

  it("um match por jogador, motivo mais forte primeiro", () => {
    const m = findDuplicateCandidates({ nickname: "joaost", discord: "joao#1234", eaId: "maria_ea" }, existing);
    expect(m.map((x) => x.playerId)).toEqual(["p1", "p2"]);
    expect(m[0].reason).toBe("DISCORD");
  });

  it("valores vazios não casam com null", () => {
    expect(findDuplicateCandidates({ discord: "", eaId: "  " }, existing)).toEqual([]);
  });
});
