-- Email routing across free-tier providers (email/email-router.ts): which provider sent each
-- outbox row, and how many emails each provider accepted per UTC day. Additive only.

ALTER TABLE "OutboundEmail" ADD COLUMN "provider" TEXT;
ALTER TABLE "OutboundEmail" ADD CONSTRAINT "OutboundEmail_provider_check"
    CHECK ("provider" IS NULL OR "provider" IN ('resend', 'brevo', 'mailjet', 'cloudflare'));

CREATE TABLE "EmailProviderUsage" (
    "provider" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "EmailProviderUsage_pkey" PRIMARY KEY ("provider", "day"),
    CONSTRAINT "EmailProviderUsage_provider_check" CHECK ("provider" IN ('resend', 'brevo', 'mailjet', 'cloudflare')),
    CONSTRAINT "EmailProviderUsage_count_check" CHECK ("count" >= 0)
);
