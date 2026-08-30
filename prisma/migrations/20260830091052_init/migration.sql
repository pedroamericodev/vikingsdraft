-- CreateTable
CREATE TABLE "Player" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "publicId" TEXT NOT NULL,
    "name" TEXT,
    "nickname" TEXT NOT NULL,
    "discord" TEXT,
    "whatsapp" TEXT,
    "eaId" TEXT,
    "platform" TEXT,
    "city" TEXT,
    "state" TEXT,
    "birthDate" DATETIME,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "TryoutEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "publicId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "startDate" DATETIME,
    "endDate" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "TryoutRegistration" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "playerId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "primaryPosition" TEXT NOT NULL,
    "secondaryPosition" TEXT,
    "tertiaryPosition" TEXT,
    "preferredFoot" TEXT,
    "competitiveExperience" TEXT,
    "previousTeams" TEXT,
    "leaguesPlayed" TEXT,
    "achievements" TEXT,
    "availability" TEXT,
    "registrationSource" TEXT,
    "status" TEXT NOT NULL DEFAULT 'REGISTERED',
    "registeredAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "TryoutRegistration_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TryoutRegistration_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "TryoutEvent" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TryoutSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "eventId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "startTime" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PLANNED',
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "TryoutSession_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "TryoutEvent" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TryoutSessionPlayer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "attendance" TEXT NOT NULL DEFAULT 'PENDING',
    "calledAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "checkedAt" DATETIME,
    CONSTRAINT "TryoutSessionPlayer_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "TryoutSession" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TryoutSessionPlayer_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "TryoutRegistration" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TryoutMatch" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL,
    "name" TEXT,
    "teamAName" TEXT NOT NULL DEFAULT 'Time A',
    "teamBName" TEXT NOT NULL DEFAULT 'Time B',
    "scoreA" INTEGER,
    "scoreB" INTEGER,
    "startedAt" DATETIME,
    "endedAt" DATETIME,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "TryoutMatch_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "TryoutSession" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TryoutMatchPlayer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "matchId" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "team" TEXT NOT NULL,
    "position" TEXT NOT NULL,
    CONSTRAINT "TryoutMatchPlayer_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "TryoutMatch" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TryoutMatchPlayer_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "TryoutRegistration" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Evaluation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "registrationId" TEXT NOT NULL,
    "sessionId" TEXT,
    "matchId" TEXT,
    "positionPlayed" TEXT,
    "criteria" TEXT NOT NULL,
    "overall" REAL NOT NULL,
    "comment" TEXT,
    "evaluator" TEXT,
    "isSecond" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "Evaluation_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "TryoutRegistration" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Evaluation_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "TryoutSession" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Evaluation_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "TryoutMatch" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PlayerNote" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "registrationId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "author" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PlayerNote_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "TryoutRegistration" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "RegistrationStatusHistory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "registrationId" TEXT NOT NULL,
    "previousStatus" TEXT,
    "newStatus" TEXT NOT NULL,
    "reason" TEXT,
    "actor" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RegistrationStatusHistory_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "TryoutRegistration" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Draft" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "publicId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SETUP',
    "mode" TEXT NOT NULL DEFAULT 'RANDOM',
    "targetPerTeam" INTEGER,
    "composition" TEXT,
    "round" INTEGER NOT NULL DEFAULT 1,
    "currentTeamIndex" INTEGER NOT NULL DEFAULT 0,
    "startedAt" DATETIME,
    "finishedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Draft_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "TryoutEvent" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DraftTeam" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "publicId" TEXT NOT NULL,
    "draftId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "shortName" TEXT,
    "logo" TEXT,
    "captain" TEXT,
    "draftOrder" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DraftTeam_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "Draft" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DraftPick" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "draftId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "pickNumber" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "activeKey" TEXT,
    "requestId" TEXT,
    "seed" TEXT,
    "invalidReason" TEXT,
    "invalidNote" TEXT,
    "drawnAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedAt" DATETIME,
    "invalidatedAt" DATETIME,
    CONSTRAINT "DraftPick_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "Draft" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DraftPick_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "DraftTeam" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DraftPick_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "TryoutRegistration" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DraftEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "draftId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "payload" TEXT NOT NULL,
    "actor" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DraftEvent_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "Draft" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "IntegrationExport" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "eventId" TEXT NOT NULL,
    "draftId" TEXT,
    "format" TEXT NOT NULL,
    "target" TEXT,
    "payload" TEXT NOT NULL,
    "actor" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IntegrationExport_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "TryoutEvent" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "IntegrationExport_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "Draft" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "payload" TEXT,
    "actor" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "Player_publicId_key" ON "Player"("publicId");

-- CreateIndex
CREATE INDEX "Player_nickname_idx" ON "Player"("nickname");

-- CreateIndex
CREATE INDEX "Player_discord_idx" ON "Player"("discord");

-- CreateIndex
CREATE INDEX "Player_eaId_idx" ON "Player"("eaId");

-- CreateIndex
CREATE UNIQUE INDEX "TryoutEvent_publicId_key" ON "TryoutEvent"("publicId");

-- CreateIndex
CREATE UNIQUE INDEX "TryoutEvent_slug_key" ON "TryoutEvent"("slug");

-- CreateIndex
CREATE INDEX "TryoutRegistration_eventId_status_idx" ON "TryoutRegistration"("eventId", "status");

-- CreateIndex
CREATE INDEX "TryoutRegistration_eventId_primaryPosition_idx" ON "TryoutRegistration"("eventId", "primaryPosition");

-- CreateIndex
CREATE UNIQUE INDEX "TryoutRegistration_playerId_eventId_key" ON "TryoutRegistration"("playerId", "eventId");

-- CreateIndex
CREATE INDEX "TryoutSession_eventId_date_idx" ON "TryoutSession"("eventId", "date");

-- CreateIndex
CREATE INDEX "TryoutSessionPlayer_registrationId_idx" ON "TryoutSessionPlayer"("registrationId");

-- CreateIndex
CREATE UNIQUE INDEX "TryoutSessionPlayer_sessionId_registrationId_key" ON "TryoutSessionPlayer"("sessionId", "registrationId");

-- CreateIndex
CREATE INDEX "TryoutMatch_sessionId_idx" ON "TryoutMatch"("sessionId");

-- CreateIndex
CREATE INDEX "TryoutMatchPlayer_registrationId_idx" ON "TryoutMatchPlayer"("registrationId");

-- CreateIndex
CREATE UNIQUE INDEX "TryoutMatchPlayer_matchId_registrationId_key" ON "TryoutMatchPlayer"("matchId", "registrationId");

-- CreateIndex
CREATE INDEX "Evaluation_registrationId_createdAt_idx" ON "Evaluation"("registrationId", "createdAt");

-- CreateIndex
CREATE INDEX "Evaluation_sessionId_idx" ON "Evaluation"("sessionId");

-- CreateIndex
CREATE INDEX "PlayerNote_registrationId_createdAt_idx" ON "PlayerNote"("registrationId", "createdAt");

-- CreateIndex
CREATE INDEX "RegistrationStatusHistory_registrationId_createdAt_idx" ON "RegistrationStatusHistory"("registrationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Draft_publicId_key" ON "Draft"("publicId");

-- CreateIndex
CREATE INDEX "Draft_eventId_idx" ON "Draft"("eventId");

-- CreateIndex
CREATE UNIQUE INDEX "DraftTeam_publicId_key" ON "DraftTeam"("publicId");

-- CreateIndex
CREATE INDEX "DraftTeam_draftId_draftOrder_idx" ON "DraftTeam"("draftId", "draftOrder");

-- CreateIndex
CREATE UNIQUE INDEX "DraftPick_activeKey_key" ON "DraftPick"("activeKey");

-- CreateIndex
CREATE UNIQUE INDEX "DraftPick_requestId_key" ON "DraftPick"("requestId");

-- CreateIndex
CREATE INDEX "DraftPick_draftId_status_idx" ON "DraftPick"("draftId", "status");

-- CreateIndex
CREATE INDEX "DraftPick_teamId_status_idx" ON "DraftPick"("teamId", "status");

-- CreateIndex
CREATE INDEX "DraftPick_registrationId_idx" ON "DraftPick"("registrationId");

-- CreateIndex
CREATE INDEX "DraftEvent_draftId_createdAt_idx" ON "DraftEvent"("draftId", "createdAt");

-- CreateIndex
CREATE INDEX "IntegrationExport_eventId_createdAt_idx" ON "IntegrationExport"("eventId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");
