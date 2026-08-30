# Vikings Tryout

Plataforma operacional da peneira de EA FC Pro Clubs do Vikings: cadastro de jogadores, inscrição no evento, sessões de teste com presença, times de partida, avaliações, classificação e o **Draft** (sorteio auditável dos times), com export e API para o ProClubsFC.

Não é sistema de campeonato: não há tabela, jogos oficiais nem standings.

## Stack

- Next.js 16 (App Router, Server Components, Server Actions, Route Handlers), React 19, TypeScript strict
- Tailwind v4 + shadcn (Base UI)
- Prisma 6 + SQLite (trocar o provider para PostgreSQL é uma mudança de `schema.prisma` + `DATABASE_URL`)
- Zod 4 na borda (SQLite não tem enum; status e posições são `String` validados em `src/domain/*`)
- Vitest com banco de teste isolado

## Rodar

```bash
npm install
cp .env.example .env        # ajustar ADMIN_PASSWORD, AUTH_SECRET e INTEGRATION_API_TOKEN
npm run db:migrate
npm run db:seed             # evento "Peneira Vikings 2026" + base de jogadores
npm run dev
```

Painel em `http://localhost:3000/admin` (senha = `ADMIN_PASSWORD`).

Variáveis (`.env.example`):

| Variável | Uso |
| --- | --- |
| `DATABASE_URL` | SQLite local (`file:./dev.db`) |
| `ADMIN_PASSWORD` | Senha única do painel |
| `AUTH_SECRET` | Assina o cookie de sessão (`openssl rand -hex 32`) |
| `INTEGRATION_API_TOKEN` | Bearer token da API pública `/api/v1` |

## Scripts

| Script | O que faz |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm run lint` / `typecheck` | ESLint / `tsc --noEmit` |
| `npm test -- <arquivo>` | Recria `prisma/test.db` e roda o Vitest. `TEST_DB_NAME=x` isola suites paralelas |
| `npm run db:migrate` / `db:deploy` | `prisma migrate dev` / `deploy` |
| `npm run db:seed` / `db:studio` | Seed idempotente / Prisma Studio |
| `npm run check` | lint + typecheck + test + build |

Após criar rotas novas: `npx next typegen` (gera `PageProps`/`RouteContext`).

## Fluxo operacional

Cadastro/importação → confirmação → sessão (convocação, check-in, times de teste com posição efetivamente jogada) → avaliações (nunca sobrescritas; 2ª avaliação) → decisão humana (apto ao Draft / reserva / corte) → Draft (ordem e picks sorteados no servidor com seed gravada; `DraftEvent` imutável; confirmação/invalidação com motivo) → resultado → export CSV/JSON e API para o ProClubsFC.

Regras que não mudam pela UI: status de inscrição só muda por `changeRegistrationStatus` (histórico + auditoria); a nota da peneira nunca entra no sorteio — decide só quem entra no pool; o sorteio é decidido no backend, a animação do Draft Live apenas exibe.

O teste `tests/e2e-flow.test.ts` percorre esse fluxo de ponta a ponta em nível de serviço.

## Estrutura

```
prisma/               schema, migrations, seed (+ seed-data/)
src/app/              rotas (App Router)
  admin/              painel: painel, pendências, jogadores, peneira, avaliações, classificação, draft, integrações, configurações
  (public)/inscricao/ formulário público de inscrição (?evento=<slug>, só com inscrições abertas)
  draft/live/         tela pública para transmissão do Draft (/draft/live e /draft/live/<publicId>)
  api/v1/             API pública versionada (Bearer token)
  api/admin/          endpoints internos protegidos por sessão (ex.: export de draft)
  login/              autenticação do painel (senha única + cookie assinado; proxy.ts protege /admin)
src/domain/           regras puras e testáveis: posições, status, critérios, RNG, CSV, sugestão/escalação, draft
src/server/
  auth.ts             sessão admin + verificação do token de integração
  services/           regra de negócio (Prisma); sem next/* além de server-only
  actions/            server actions (requireAdmin + Zod + actionResult)
src/integrations/
  proclubsfc/         contrato v1, mapper puro e serviço de export/publicação
src/components/       ui/ (shadcn), admin/ (shell), domain/ (badges)
tests/                setup do banco de teste e helpers
```

## Integração ProClubsFC

O ProClubsFC consome o resultado do Draft por uma API read-only. O painel (`/admin/integracoes`) mostra a URL do evento corrente, o estado do token e o histórico de exports; nada é enviado ativamente — o ProClubsFC faz o pull.

### Endpoint

```
GET /api/v1/events/{eventId}/draft-result
GET /api/v1/health                          (sem autenticação → { "ok": true, "version": "1" })
```

`eventId` é o `publicId` (UUID) do evento, exibido em `/admin/integracoes`. A resposta é sempre o **draft finalizado mais recente** do evento. Drafts em configuração, ao vivo ou pausados nunca são expostos.

Headers de resposta: `Cache-Control: no-store`, `X-API-Version: 1`.

### Autenticação

```
Authorization: Bearer <INTEGRATION_API_TOKEN>
```

Token único, definido em `INTEGRATION_API_TOKEN`. Comparação em tempo constante. Sem token configurado no servidor, toda chamada recebe 401.

```bash
curl -H "Authorization: Bearer $INTEGRATION_API_TOKEN" \
  https://tryout.exemplo.com/api/v1/events/0f8a7b2c-5d6e-4f10-9a3b-1c2d3e4f5a6b/draft-result
```

### Payload (v1)

```json
{
  "version": "1",
  "eventId": "0f8a7b2c-5d6e-4f10-9a3b-1c2d3e4f5a6b",
  "eventName": "Peneira Vikings 2026",
  "eventSlug": "peneira-vikings-2026",
  "draftId": "7c1e9d4a-2b3f-4c5d-8e6f-0a1b2c3d4e5f",
  "draftName": "Draft Final",
  "status": "FINISHED",
  "completedAt": "2026-09-14T23:12:40.000Z",
  "generatedAt": "2026-09-15T12:00:03.512Z",
  "teams": [
    {
      "id": "3a4b5c6d-7e8f-4a1b-9c2d-3e4f5a6b7c8d",
      "name": "Vikings Blue",
      "shortName": "VKB",
      "draftOrder": 1,
      "captain": "Ragnar",
      "players": [
        {
          "id": "9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b",
          "externalId": "9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b",
          "name": "João Silva",
          "nickname": "Ragnar",
          "eaId": "ragnar_vk",
          "platform": "PS5",
          "positions": { "primary": "GK", "secondary": "CB", "tertiary": null }
        }
      ]
    },
    {
      "id": "1b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e",
      "name": "Vikings Red",
      "shortName": "VKR",
      "draftOrder": 2,
      "captain": null,
      "players": []
    }
  ]
}
```

| Campo | Fonte | Notas |
| --- | --- | --- |
| `eventId`, `draftId`, `teams[].id`, `players[].id` | `publicId` (UUID) do modelo | Estáveis; nunca o id interno |
| `players[].externalId` | igual a `players[].id` | Mantido por compatibilidade com o primeiro consumidor |
| `completedAt`, `generatedAt` | ISO 8601 UTC | `completedAt` pode ser `null` |
| `teams[]` | ordenados por `draftOrder` (nulos por último) | |
| `teams[].players[]` | só picks **CONFIRMED**, na ordem do sorteio | Picks invalidados ou pendentes não aparecem |
| `positions.*` | `GK`, `CB`, `CDM`, `MID`, `WING`, `ST` ou `null` | Códigos internos, não labels |
| `platform` | `PS5`, `PS4`, `XBOX`, `PC` ou `null` | |

### Erros

Sempre `{ "error": { "code": string, "message": string } }`:

| HTTP | `code` | Quando |
| --- | --- | --- |
| 401 | `UNAUTHORIZED` | Header ausente, formato errado ou token inválido |
| 404 | `NOT_FOUND` | Evento inexistente ou sem draft finalizado |
| 500 | `INTERNAL` | Falha inesperada. Inclui `correlationId` para rastrear no log do servidor; nenhum detalhe interno é exposto |

### Versionamento

O caminho carrega a versão (`/api/v1`) e o payload repete em `version`. Campos podem ser **adicionados** na v1 sem aviso; remoção, renomeação ou mudança de tipo vira `/api/v2`. Tipos do contrato em `src/integrations/proclubsfc/types.ts`.

### O que NÃO é enviado

Por regra (e por teste automatizado em `mapper.test.ts` / `service.test.ts`), o payload nunca contém:

- contato: WhatsApp, Discord, cidade/UF, data de nascimento
- notas do operador, avaliações (critérios, nota, comentários), histórico de status
- status interno da inscrição, motivos de invalidação de pick
- ids internos (cuid) de qualquer tabela

O `select` do Prisma no serviço já restringe as colunas na origem; o mapper só copia o que o contrato declara.

### Export para o operador

Em `/admin/integracoes`, cada draft finalizado tem **Exportar CSV** / **Exportar JSON** (`GET /api/admin/drafts/{draftId}/export?format=csv|json`, protegido pela sessão do painel) e **Disponibilizar para ProClubsFC**, que grava um snapshot do payload em `IntegrationExport` (destino `proclubsfc`) com auditoria. Downloads também ficam registrados (destino `download`).

CSV: UTF-8 com BOM, CRLF, separador vírgula. Colunas: `team,teamShortName,draftOrder,playerId,nickname,name,eaId,platform,primaryPosition,secondaryPosition,tertiaryPosition`.
