import { apiJson } from "../_lib/responses";
import { PROCLUBSFC_API_VERSION } from "@/integrations/proclubsfc/types";

export async function GET() {
  return apiJson({ ok: true, version: PROCLUBSFC_API_VERSION });
}
