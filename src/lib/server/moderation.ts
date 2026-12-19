import "server-only";
import { msg } from "@/i18n/msg";
import type { SessionUser } from "./auth";
import { prisma } from "./db";
import { forbidden, notFound } from "./http";

export function requireAdmin(user: SessionUser) {
  if (user.role !== "ADMIN") throw forbidden(msg("errors.moderatorRequired"));
}

export async function listReports(status: "OPEN" | "DISMISSED" | "ACTIONED" = "OPEN") {
  const reports = await prisma.report.findMany({
    where: { status },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      reporter: { select: { username: true } },
      memory: { select: { id: true, title: true, description: true, status: true, visibility: true, user: { select: { username: true } } } },
    },
  });
  return reports.map((r) => ({
    id: r.id,
    reason: r.reason,
    details: r.details,
    status: r.status,
    createdAt: r.createdAt.toISOString(),
    reporter: r.reporter.username,
    memory: {
      id: r.memory.id,
      title: r.memory.title,
      excerpt: r.memory.description.slice(0, 280),
      status: r.memory.status,
      author: r.memory.user.username,
    },
  }));
}

/** dismiss: keep the story; hide: remove it from public view; restore: make a hidden story visible again. */
export async function resolveReport(reportId: string, action: "dismiss" | "hide" | "restore") {
  const report = await prisma.report.findUnique({ where: { id: reportId } });
  if (!report) throw notFound("report");
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    if (action === "hide") {
      await tx.memory.update({ where: { id: report.memoryId }, data: { status: "HIDDEN" } });
      await tx.report.updateMany({ where: { memoryId: report.memoryId, status: "OPEN" }, data: { status: "ACTIONED", resolvedAt: now } });
    } else if (action === "restore") {
      await tx.memory.update({ where: { id: report.memoryId }, data: { status: "ACTIVE" } });
      await tx.report.update({ where: { id: reportId }, data: { status: "DISMISSED", resolvedAt: now } });
    } else {
      await tx.report.update({ where: { id: reportId }, data: { status: "DISMISSED", resolvedAt: now } });
    }
  });
  return { ok: true };
}
