import { PLATFORMS, type Platform } from "./statuses";
import { normalizePositionSet, parsePosition, type Position } from "./positions";

/* ------------------------------------------------------------------ */
/* Parser genérico                                                     */
/* ------------------------------------------------------------------ */

export type CsvDelimiter = "," | ";" | "\t";

export type CsvTable = {
  headers: string[];
  /** Linhas de dados; `line` é o número da linha no arquivo (1-based, cabeçalho = 1). */
  rows: { line: number; cells: string[] }[];
  delimiter: CsvDelimiter;
};

/**
 * Escolhe o separador pela contagem fora de aspas na primeira linha. Planilha
 * brasileira exportada do Excel usa ";" — precisa funcionar sem o operador
 * saber a diferença.
 */
export function detectDelimiter(firstLine: string): CsvDelimiter {
  const counts: Record<CsvDelimiter, number> = { ",": 0, ";": 0, "\t": 0 };
  let inQuotes = false;
  for (const ch of firstLine) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && (ch === "," || ch === ";" || ch === "\t")) counts[ch]++;
  }
  if (counts[";"] > counts[","] && counts[";"] >= counts["\t"]) return ";";
  if (counts["\t"] > counts[","] && counts["\t"] > counts[";"]) return "\t";
  return ",";
}

/** RFC 4180 com tolerância: BOM, CRLF, aspas escapadas, quebra de linha dentro de aspas. */
export function parseCsv(input: string): CsvTable {
  const text = input.replace(/^﻿/, "");
  const firstLineEnd = text.search(/\r?\n/);
  const delimiter = detectDelimiter(firstLineEnd === -1 ? text : text.slice(0, firstLineEnd));

  const records: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let cur = "";
  let inQuotes = false;
  let line = 1;
  let recordStart = 1;

  const endRecord = () => {
    cells.push(cur);
    records.push({ line: recordStart, cells });
    cells = [];
    cur = "";
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cur += '"';
          i++;
        } else inQuotes = false;
      } else {
        if (ch === "\n") line++;
        cur += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      cells.push(cur);
      cur = "";
    } else if (ch === "\r") {
      // CRLF: o \n seguinte fecha o registro.
      if (text[i + 1] !== "\n") {
        endRecord();
        line++;
        recordStart = line;
      }
    } else if (ch === "\n") {
      endRecord();
      line++;
      recordStart = line;
    } else {
      cur += ch;
    }
  }
  if (cur.length > 0 || cells.length > 0) endRecord();

  const nonEmpty = records.filter((r) => r.cells.some((c) => c.trim().length > 0));
  if (nonEmpty.length === 0) return { headers: [], rows: [], delimiter };
  const [head, ...rows] = nonEmpty;
  return {
    headers: head.cells.map((h) => h.trim()),
    rows: rows.map((r) => ({ line: r.line, cells: r.cells.map((c) => c.trim()) })),
    delimiter,
  };
}

/* ------------------------------------------------------------------ */
/* Mapeamento do CSV de jogadores                                       */
/* ------------------------------------------------------------------ */

export const IMPORT_FIELDS = [
  "name",
  "nickname",
  "discord",
  "whatsapp",
  "eaId",
  "platform",
  "primaryPosition",
  "secondaryPosition",
  "tertiaryPosition",
] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];

export const IMPORT_FIELD_LABELS: Record<ImportField, string> = {
  name: "Nome",
  nickname: "Nickname",
  discord: "Discord",
  whatsapp: "WhatsApp",
  eaId: "EA ID",
  platform: "Plataforma",
  primaryPosition: "Posição primária",
  secondaryPosition: "Posição secundária",
  tertiaryPosition: "Posição terciária",
};

const REQUIRED_HEADERS: readonly ImportField[] = ["nickname", "primaryPosition"];

/** Cabeçalhos são comparados após normalizar (sem acento, minúsculo, só [a-z0-9]). */
const HEADER_ALIASES: Record<ImportField, readonly string[]> = {
  name: ["name", "nome", "nomecompleto", "jogador", "fullname"],
  nickname: ["nickname", "nick", "apelido", "gamertag", "psn", "psnid", "nomenojogo", "nomeingame", "ingame"],
  discord: ["discord", "discordid", "usuariodiscord", "discorduser", "discordtag"],
  whatsapp: ["whatsapp", "telefone", "celular", "phone", "fone", "contato", "zap", "whats"],
  eaId: ["eaid", "ea", "idea", "eafcid", "origin", "originid", "idorigin", "eaaccount", "contaea"],
  platform: ["platform", "plataforma", "console", "sistema"],
  primaryPosition: [
    "primaryposition",
    "posicaoprimaria",
    "primaria",
    "posicao1",
    "posicaoprincipal",
    "principal",
    "posicao",
    "position",
    "pos1",
    "primary",
  ],
  secondaryPosition: ["secondaryposition", "posicaosecundaria", "secundaria", "posicao2", "pos2", "secondary"],
  tertiaryPosition: ["tertiaryposition", "posicaoterciaria", "terciaria", "posicao3", "pos3", "tertiary"],
};

export function normalizeHeader(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export type HeaderMap = {
  /** Índice da coluna → campo (null se a coluna é desconhecida). */
  columns: (ImportField | null)[];
  missing: ImportField[];
  unknown: string[];
};

export function mapHeaders(headers: string[]): HeaderMap {
  const columns: (ImportField | null)[] = [];
  const unknown: string[] = [];
  const found = new Set<ImportField>();
  for (const h of headers) {
    const key = normalizeHeader(h);
    const field = (IMPORT_FIELDS as readonly ImportField[]).find(
      (f) => !found.has(f) && HEADER_ALIASES[f].includes(key),
    );
    if (field) {
      found.add(field);
      columns.push(field);
    } else {
      columns.push(null);
      if (h.length > 0) unknown.push(h);
    }
  }
  return { columns, missing: REQUIRED_HEADERS.filter((f) => !found.has(f)), unknown };
}

export function parsePlatform(raw: string | null | undefined): Platform | null {
  if (!raw) return null;
  const v = raw.trim().toUpperCase().replace(/[\s_-]+/g, "");
  if ((PLATFORMS as readonly string[]).includes(v)) return v as Platform;
  const aliases: Record<string, Platform> = {
    PLAYSTATION5: "PS5",
    PLAYSTATION4: "PS4",
    PLAYSTATION: "PS5",
    PS: "PS5",
    XBOXSERIES: "XBOX",
    XBOXSERIESX: "XBOX",
    XBOXSERIESS: "XBOX",
    XBOXONE: "XBOX",
    XSX: "XBOX",
    XSS: "XBOX",
    XONE: "XBOX",
    COMPUTADOR: "PC",
    STEAM: "PC",
    EAAPP: "PC",
    ORIGIN: "PC",
  };
  return aliases[v] ?? null;
}

export type ImportRowValues = {
  name: string | null;
  nickname: string;
  discord: string | null;
  whatsapp: string | null;
  eaId: string | null;
  platform: Platform | null;
  primaryPosition: Position;
  secondaryPosition: Position | null;
  tertiaryPosition: Position | null;
};

export type ImportRowError = { field: ImportField | "row"; message: string };

export type ParsedImportRow = {
  line: number;
  raw: Partial<Record<ImportField, string>>;
  /** null quando a linha tem erro. */
  values: ImportRowValues | null;
  errors: ImportRowError[];
  warnings: string[];
};

export type ParsedImportCsv = {
  headerErrors: string[];
  headerMap: HeaderMap;
  rows: ParsedImportRow[];
};

function emptyToNull(v: string | undefined): string | null {
  const t = v?.trim() ?? "";
  return t.length > 0 ? t : null;
}

export function parseImportRow(line: number, raw: Partial<Record<ImportField, string>>): ParsedImportRow {
  const errors: ImportRowError[] = [];
  const warnings: string[] = [];

  const nickname = emptyToNull(raw.nickname);
  if (!nickname) errors.push({ field: "nickname", message: "Nickname é obrigatório." });

  const primary = parsePosition(raw.primaryPosition);
  if (!primary) {
    errors.push({
      field: "primaryPosition",
      message: raw.primaryPosition?.trim()
        ? `Posição "${raw.primaryPosition.trim()}" não reconhecida.`
        : "Posição primária é obrigatória.",
    });
  }

  const optionalPosition = (field: "secondaryPosition" | "tertiaryPosition"): Position | null => {
    const v = emptyToNull(raw[field]);
    if (!v) return null;
    const p = parsePosition(v);
    if (!p) errors.push({ field, message: `Posição "${v}" não reconhecida.` });
    return p;
  };
  const secondary = optionalPosition("secondaryPosition");
  const tertiary = optionalPosition("tertiaryPosition");

  const platformRaw = emptyToNull(raw.platform);
  const platform = parsePlatform(platformRaw);
  if (platformRaw && !platform) warnings.push(`Plataforma "${platformRaw}" não reconhecida; ficará em branco.`);

  if (errors.length > 0 || !nickname || !primary) {
    return { line, raw, values: null, errors, warnings };
  }

  const normalized = normalizePositionSet({
    primaryPosition: primary,
    secondaryPosition: secondary,
    tertiaryPosition: tertiary,
  });
  warnings.push(...normalized.warnings);

  return {
    line,
    raw,
    values: {
      name: emptyToNull(raw.name),
      nickname,
      discord: emptyToNull(raw.discord),
      whatsapp: emptyToNull(raw.whatsapp),
      eaId: emptyToNull(raw.eaId),
      platform,
      ...normalized.set,
    },
    errors,
    warnings,
  };
}

/** Texto do CSV → linhas validadas, sem tocar em banco. */
export function parseImportCsv(text: string): ParsedImportCsv {
  const table = parseCsv(text);
  const headerMap = mapHeaders(table.headers);
  const headerErrors: string[] = [];
  if (table.headers.length === 0) headerErrors.push("Arquivo vazio.");
  for (const f of headerMap.missing) {
    headerErrors.push(`Coluna obrigatória ausente: ${IMPORT_FIELD_LABELS[f]} (${f}).`);
  }
  if (headerErrors.length > 0) return { headerErrors, headerMap, rows: [] };

  const rows = table.rows.map((r) => {
    const raw: Partial<Record<ImportField, string>> = {};
    headerMap.columns.forEach((field, i) => {
      if (field) raw[field] = r.cells[i] ?? "";
    });
    return parseImportRow(r.line, raw);
  });
  return { headerErrors, headerMap, rows };
}

/** Modelo servido em /admin/jogadores/importar/modelo. */
export const IMPORT_TEMPLATE_CSV =
  "name,nickname,discord,whatsapp,eaId,platform,primaryPosition,secondaryPosition,tertiaryPosition\r\n" +
  "João da Silva,Joao_ST,joao#1234,21999990000,joao_ea,PS5,ST,WING,MID\r\n" +
  "Maria Souza,MariaGK,mariasouza,,maria_ea,XBOX,GK,,\r\n";
