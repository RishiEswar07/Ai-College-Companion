-- Enable pgvector extension for semantic similarity search
CREATE EXTENSION IF NOT EXISTS "vector";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('STUDENT', 'ADMIN');

-- CreateEnum
CREATE TYPE "DocumentCategory" AS ENUM (
  'SYLLABUS',
  'TIMETABLE',
  'REGULATIONS',
  'PLACEMENT',
  'CIRCULARS',
  'ACADEMIC_MATERIALS',
  'OTHER'
);

-- CreateEnum
CREATE TYPE "ProcessingStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "ModuleType" AS ENUM ('COLLEGE', 'ACADEMIC', 'PLACEMENT', 'REGULATION');

-- CreateEnum
CREATE TYPE "MessageRole" AS ENUM ('USER', 'ASSISTANT', 'SYSTEM');

-- CreateTable: Users
CREATE TABLE "Users" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "password" TEXT NOT NULL,
  "role" "Role" NOT NULL DEFAULT 'STUDENT',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "Users_pkey" PRIMARY KEY ("id")
);

-- CreateTable: Documents
CREATE TABLE "Documents" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "originalFileName" TEXT NOT NULL,
  "filePath" TEXT NOT NULL,
  "fileHash" TEXT,
  "mimeType" TEXT NOT NULL DEFAULT 'application/pdf',
  "fileSize" INTEGER NOT NULL DEFAULT 0,
  "category" "DocumentCategory" NOT NULL DEFAULT 'OTHER',
  "isCollegeWide" BOOLEAN NOT NULL DEFAULT false,
  "extractedText" TEXT,
  "pageCount" INTEGER,
  "processingStatus" "ProcessingStatus" NOT NULL DEFAULT 'PENDING',
  "processingError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "Documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable: DocumentChunks
CREATE TABLE "DocumentChunks" (
  "id" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "chunkText" TEXT NOT NULL,
  "pageNumber" INTEGER NOT NULL,
  "chunkIndex" INTEGER NOT NULL,
  "tokenCount" INTEGER,
  "embedding" vector(768),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "DocumentChunks_pkey" PRIMARY KEY ("id")
);

-- CreateTable: Chats
CREATE TABLE "Chats" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "moduleType" "ModuleType" NOT NULL DEFAULT 'COLLEGE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "Chats_pkey" PRIMARY KEY ("id")
);

-- CreateTable: Messages
CREATE TABLE "Messages" (
  "id" TEXT NOT NULL,
  "chatId" TEXT NOT NULL,
  "role" "MessageRole" NOT NULL,
  "content" TEXT NOT NULL,
  "sources" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "Messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable: StudentProfiles
CREATE TABLE "StudentProfiles" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "department" TEXT,
  "graduationYear" INTEGER,
  "cgpa" DECIMAL(4,2),
  "currentArrears" INTEGER NOT NULL DEFAULT 0,
  "previousArrears" INTEGER NOT NULL DEFAULT 0,
  "technicalSkills" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "programmingLanguages" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "StudentProfiles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StudentProfiles_cgpa_check" CHECK ("cgpa" IS NULL OR ("cgpa" >= 0 AND "cgpa" <= 10)),
  CONSTRAINT "StudentProfiles_currentArrears_check" CHECK ("currentArrears" >= 0),
  CONSTRAINT "StudentProfiles_previousArrears_check" CHECK ("previousArrears" >= 0)
);

-- Unique Indexes
CREATE UNIQUE INDEX "Users_email_key" ON "Users"("email");
CREATE UNIQUE INDEX "Documents_userId_fileHash_key" ON "Documents"("userId", "fileHash");
CREATE UNIQUE INDEX "DocumentChunks_documentId_chunkIndex_key" ON "DocumentChunks"("documentId", "chunkIndex");
CREATE UNIQUE INDEX "StudentProfiles_userId_key" ON "StudentProfiles"("userId");

-- Standard Indexes
CREATE INDEX "Users_role_idx" ON "Users"("role");

CREATE INDEX "Documents_userId_idx" ON "Documents"("userId");
CREATE INDEX "Documents_category_idx" ON "Documents"("category");
CREATE INDEX "Documents_processingStatus_idx" ON "Documents"("processingStatus");
CREATE INDEX "Documents_isCollegeWide_category_idx" ON "Documents"("isCollegeWide", "category");
CREATE INDEX "Documents_createdAt_idx" ON "Documents"("createdAt");

CREATE INDEX "DocumentChunks_documentId_idx" ON "DocumentChunks"("documentId");
CREATE INDEX "DocumentChunks_documentId_pageNumber_idx" ON "DocumentChunks"("documentId", "pageNumber");

-- HNSW Vector Index for fast cosine similarity search (768-dim Gemini embeddings)
CREATE INDEX "DocumentChunks_embedding_hnsw_idx"
  ON "DocumentChunks"
  USING hnsw ("embedding" vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

CREATE INDEX "Chats_userId_updatedAt_idx" ON "Chats"("userId", "updatedAt");
CREATE INDEX "Chats_userId_moduleType_idx" ON "Chats"("userId", "moduleType");

CREATE INDEX "Messages_chatId_createdAt_idx" ON "Messages"("chatId", "createdAt");

CREATE INDEX "StudentProfiles_department_idx" ON "StudentProfiles"("department");
CREATE INDEX "StudentProfiles_graduationYear_idx" ON "StudentProfiles"("graduationYear");

-- Foreign Keys with Cascade Deletion Rules
ALTER TABLE "Documents"
  ADD CONSTRAINT "Documents_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "Users"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DocumentChunks"
  ADD CONSTRAINT "DocumentChunks_documentId_fkey"
  FOREIGN KEY ("documentId") REFERENCES "Documents"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Chats"
  ADD CONSTRAINT "Chats_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "Users"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Messages"
  ADD CONSTRAINT "Messages_chatId_fkey"
  FOREIGN KEY ("chatId") REFERENCES "Chats"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StudentProfiles"
  ADD CONSTRAINT "StudentProfiles_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "Users"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
