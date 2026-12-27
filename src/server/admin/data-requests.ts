// Pure module (no `server-only`) so integration tests can import it.
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { maskEmail } from "@/server/alerts/tokens";

export type DeletionRequestRow = {
  id: string;
  requestedAt: Date;
  completedAt: Date | null;
  source: string;
  /** Masked email while the person's record exists; null once deleted (or if there was none). */
  contact: string | null;
};

const COMPLETED_LIMIT = 50;

async function withContacts(
  db: PrismaClient,
  requests: { id: string; subscriberId: string | null; leadId: string | null; requestedAt: Date; completedAt: Date | null; source: string }[],
): Promise<DeletionRequestRow[]> {
  const subscriberIds = requests.flatMap((r) => (r.subscriberId ? [r.subscriberId] : []));
  const leadIds = requests.flatMap((r) => (r.leadId ? [r.leadId] : []));
  const [subscribers, leads] = await Promise.all([
    db.alertSubscriber.findMany({ where: { id: { in: subscriberIds } }, select: { id: true, email: true } }),
    db.lead.findMany({ where: { id: { in: leadIds } }, select: { id: true, email: true } }),
  ]);
  const subscriberEmail = new Map(subscribers.map((s) => [s.id, s.email]));
  const leadEmail = new Map(leads.map((l) => [l.id, l.email]));
  return requests.map((r) => {
    const email = (r.subscriberId && subscriberEmail.get(r.subscriberId)) || (r.leadId && leadEmail.get(r.leadId)) || null;
    return {
      id: r.id,
      requestedAt: r.requestedAt,
      completedAt: r.completedAt,
      source: r.source,
      contact: email ? maskEmail(email) : null,
    };
  });
}

export async function listDeletionRequests(db: PrismaClient): Promise<{ open: DeletionRequestRow[]; completed: DeletionRequestRow[] }> {
  const [open, completed] = await Promise.all([
    db.dataDeletionRequest.findMany({ where: { completedAt: null }, orderBy: { requestedAt: "asc" } }),
    db.dataDeletionRequest.findMany({
      where: { completedAt: { not: null } },
      orderBy: { completedAt: "desc" },
      take: COMPLETED_LIMIT,
    }),
  ]);
  return { open: await withContacts(db, open), completed: await withContacts(db, completed) };
}

/**
 * Permanently removes the person's personal data in one transaction. The claim is the first write,
 * so two concurrent completions can't both run. Kept on purpose, because it holds no personal data:
 * listing snapshots and ids, showing request rows, consent history (without IP hashes), and earlier audit rows.
 */
export async function completeDeletionRequest(
  db: PrismaClient,
  actor: string,
  requestId: string,
  now: Date,
): Promise<"completed" | "already" | "not_found"> {
  return db.$transaction(async (tx) => {
    const claim = await tx.dataDeletionRequest.updateMany({
      where: { id: requestId, completedAt: null },
      data: { completedAt: now },
    });
    if (claim.count === 0) {
      const exists = await tx.dataDeletionRequest.findUnique({ where: { id: requestId }, select: { id: true } });
      return exists ? "already" : "not_found";
    }
    const request = await tx.dataDeletionRequest.findUniqueOrThrow({ where: { id: requestId } });
    const subscriber = request.subscriberId
      ? await tx.alertSubscriber.findUnique({ where: { id: request.subscriberId } })
      : null;

    const leadIds = new Set<string>();
    if (request.leadId) leadIds.add(request.leadId);
    if (subscriber?.leadId) leadIds.add(subscriber.leadId);
    if (subscriber) {
      const byEmail = await tx.lead.findUnique({ where: { emailNormalized: subscriber.emailNormalized }, select: { id: true } });
      if (byEmail) leadIds.add(byEmail.id);
    }

    for (const leadId of leadIds) {
      await tx.lead.updateMany({
        where: { id: leadId },
        data: { name: "Deleted lead", email: null, emailNormalized: null, phone: null, phoneNormalized: null, status: "INACTIVE" },
      });
      await tx.inquiry.updateMany({
        where: { leadId },
        data: { message: null, preferences: Prisma.DbNull, savedListings: Prisma.DbNull },
      });
      // Nobody should still be asked to contact this person about an open showing.
      await tx.showingRequest.updateMany({
        where: { inquiry: { leadId }, status: { in: ["REQUESTED", "CONTACTED", "SCHEDULED"] } },
        data: { status: "CANCELLED" },
      });
      await tx.consentRecord.updateMany({ where: { leadId }, data: { ipHash: null } });
      await tx.activity.deleteMany({ where: { leadId } });
      await tx.followUpTask.deleteMany({ where: { leadId } });
      await tx.activity.create({
        data: { leadId, kind: "deleted", summary: "Personal information deleted on request", actor, createdAt: now },
      });
    }

    if (subscriber) {
      await tx.savedSearch.deleteMany({ where: { subscriberId: subscriber.id } });
      await tx.alertSubscriber.delete({ where: { id: subscriber.id } });
    }

    await tx.auditLog.create({
      data: { actor, action: "data_request.completed", targetType: "DataDeletionRequest", targetId: requestId, createdAt: now },
    });
    return "completed";
  });
}
