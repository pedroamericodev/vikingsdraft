import { isAuthenticated } from "@/server/auth";
import { IMPORT_TEMPLATE_CSV } from "@/domain/csv";

export async function GET() {
  if (!(await isAuthenticated())) return new Response("Unauthorized", { status: 401 });
  // BOM para o Excel abrir com acentos certos.
  return new Response("﻿" + IMPORT_TEMPLATE_CSV, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="modelo-jogadores.csv"',
      "Cache-Control": "no-store",
    },
  });
}
