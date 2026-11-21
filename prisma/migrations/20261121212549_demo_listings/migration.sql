-- CreateTable
CREATE TABLE "DemoListing" (
    "id" TEXT NOT NULL,
    "mlsId" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DemoListing_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DemoListing_mlsId_key" ON "DemoListing"("mlsId");
