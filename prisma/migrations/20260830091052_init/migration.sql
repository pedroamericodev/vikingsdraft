-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "Player" (
    "id" TEXT NOT NULL,
    "publicId" TEXT NOT NULL,
    "name" TEXT,
    "nickname" TEXT NOT NULL,
    "discord" TEXT,
    "whatsapp" TEXT,
    "eaId" TEXT,
    "platform" TEXT,
    "city" TEXT,
    "state" TEXT,
    "birthDate" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Player_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TryoutEvent" (
    "id" TEXT NOT NULL,
    "publicId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TryoutEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TryoutRegistration" (
    "id" TEXT NOT NULL,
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
    "registeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TryoutRegistration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TryoutSession" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "startTime" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PLANNED',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TryoutSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TryoutSessionPlayer" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "attendance" TEXT NOT NULL DEFAULT 'PENDING',
    "calledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "checkedAt" TIMESTAMP(3),

    CONSTRAINT "TryoutSessionPlayer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TryoutMatch" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "name" TEXT,
    "teamAName" TEXT NOT NULL DEFAULT 'Time A',
    "teamBName" TEXT NOT NULL DEFAULT 'Time B',
    "scoreA" INTEGER,
    "scoreB" INTEGER,
    "startedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TryoutMatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TryoutMatchPlayer" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "team" TEXT NOT NULL,
    "position" TEXT NOT NULL,

    CONSTRAINT "TryoutMatchPlayer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Evaluation" (
    "id" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "sessionId" TEXT,
    "matchId" TEXT,
    "positionPlayed" TEXT,
    "criteria" TEXT NOT NULL,
    "overall" DOUBLE PRECISION NOT NULL,
    "comment" TEXT,
    "evaluator" TEXT,
    "isSecond" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Evaluation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlayerNote" (
    "id" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "author" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlayerNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegistrationStatusHistory" (
    "id" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "previousStatus" TEXT,
    "newStatus" TEXT NOT NULL,
    "reason" TEXT,
    "actor" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RegistrationStatusHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Draft" (
    "id" TEXT NOT NULL,
    "publicId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SETUP',
    "mode" TEXT NOT NULL DEFAULT 'RANDOM',
    "targetPerTeam" INTEGER,
    "composition" TEXT,
    "round" INTEGER NOT NULL DEFAULT 1,
    "currentTeamIndex" INTEGER NOT NULL DEFAULT 0,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Draft_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DraftTeam" (
    "id" TEXT NOT NULL,
    "publicId" TEXT NOT NULL,
    "draftId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "shortName" TEXT,
    "logo" TEXT,
    "captain" TEXT,
    "draftOrder" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DraftTeam_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DraftPick" (
    "id" TEXT NOT NULL,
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
    "drawnAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedAt" TIMESTAMP(3),
    "invalidatedAt" TIMESTAMP(3),

    CONSTRAINT "DraftPick_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DraftEvent" (
    "id" TEXT NOT NULL,
    "draftId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "payload" TEXT NOT NULL,
    "actor" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DraftEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntegrationExport" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "draftId" TEXT,
    "format" TEXT NOT NULL,
    "target" TEXT,
    "payload" TEXT NOT NULL,
    "actor" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IntegrationExport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "payload" TEXT,
    "actor" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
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

-- AddForeignKey
ALTER TABLE "TryoutRegistration" ADD CONSTRAINT "TryoutRegistration_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TryoutRegistration" ADD CONSTRAINT "TryoutRegistration_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "TryoutEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TryoutSession" ADD CONSTRAINT "TryoutSession_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "TryoutEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TryoutSessionPlayer" ADD CONSTRAINT "TryoutSessionPlayer_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "TryoutSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TryoutSessionPlayer" ADD CONSTRAINT "TryoutSessionPlayer_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "TryoutRegistration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TryoutMatch" ADD CONSTRAINT "TryoutMatch_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "TryoutSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TryoutMatchPlayer" ADD CONSTRAINT "TryoutMatchPlayer_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "TryoutMatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TryoutMatchPlayer" ADD CONSTRAINT "TryoutMatchPlayer_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "TryoutRegistration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Evaluation" ADD CONSTRAINT "Evaluation_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "TryoutRegistration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Evaluation" ADD CONSTRAINT "Evaluation_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "TryoutSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Evaluation" ADD CONSTRAINT "Evaluation_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "TryoutMatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayerNote" ADD CONSTRAINT "PlayerNote_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "TryoutRegistration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegistrationStatusHistory" ADD CONSTRAINT "RegistrationStatusHistory_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "TryoutRegistration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Draft" ADD CONSTRAINT "Draft_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "TryoutEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DraftTeam" ADD CONSTRAINT "DraftTeam_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "Draft"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DraftPick" ADD CONSTRAINT "DraftPick_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "Draft"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DraftPick" ADD CONSTRAINT "DraftPick_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "DraftTeam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DraftPick" ADD CONSTRAINT "DraftPick_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "TryoutRegistration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DraftEvent" ADD CONSTRAINT "DraftEvent_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "Draft"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntegrationExport" ADD CONSTRAINT "IntegrationExport_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "TryoutEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntegrationExport" ADD CONSTRAINT "IntegrationExport_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "Draft"("id") ON DELETE SET NULL ON UPDATE CASCADE;
