import { Injectable, NotFoundException } from '@nestjs/common';
import {
  PLACEMENT_DOMAINS,
  placementDomainReady,
  type AdminPlacementOverviewDto,
  type AdminPlacementQuestionDto,
  type PlacementDomain,
  type PlacementImportInput,
  type PlacementImportResultDto,
  type PlacementOption,
  type PlacementQuestionLevel,
} from '@academy/shared';
import type { PlacementQuestion, Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

function toDto(q: PlacementQuestion): AdminPlacementQuestionDto {
  return {
    id: q.id,
    domain: q.domain as PlacementDomain,
    level: q.level as PlacementQuestionLevel,
    subtopic: q.subtopic,
    kind: q.kind,
    promptEn: q.promptEn,
    explanationEn: q.explanationEn,
    options: q.options as unknown as PlacementOption[],
    active: q.active,
    createdAt: q.createdAt.toISOString(),
  };
}

/** The placement test's question bank (FEATURES.md 6.1). */
@Injectable()
export class PlacementBankService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Active questions per domain and level, and whether students can take each domain. */
  async overview(): Promise<AdminPlacementOverviewDto> {
    const rows = await this.prisma.placementQuestion.groupBy({
      by: ['domain', 'level', 'active'],
      _count: { _all: true },
    });
    return {
      domains: PLACEMENT_DOMAINS.map((domain) => {
        const byLevel: [number, number, number, number] = [0, 0, 0, 0];
        let inactive = 0;
        for (const r of rows) {
          if (r.domain !== domain) continue;
          if (r.active && r.level >= 1 && r.level <= 4)
            byLevel[r.level - 1] = byLevel[r.level - 1]! + r._count._all;
          else if (!r.active) inactive += r._count._all;
        }
        return {
          domain,
          byLevel,
          active: byLevel.reduce((a, b) => a + b, 0),
          inactive,
          ready: placementDomainReady(byLevel),
        };
      }),
    };
  }

  async list(domain?: PlacementDomain): Promise<AdminPlacementQuestionDto[]> {
    const rows = await this.prisma.placementQuestion.findMany({
      where: domain ? { domain } : { domain: { in: [...PLACEMENT_DOMAINS] } },
      orderBy: [
        { domain: 'asc' },
        { level: 'asc' },
        { subtopic: 'asc' },
        { createdAt: 'asc' },
        { id: 'asc' },
      ],
    });
    return rows.map(toDto);
  }

  /** All or nothing: REPLACE removes the bank of every domain in the upload first. */
  async import(input: PlacementImportInput, actorId: string): Promise<PlacementImportResultDto> {
    const domains = [...new Set(input.questions.map((q) => q.domain))];
    return this.prisma.$transaction(async (tx) => {
      const removed =
        input.mode === 'REPLACE'
          ? (await tx.placementQuestion.deleteMany({ where: { domain: { in: domains } } })).count
          : 0;
      const data: Prisma.PlacementQuestionCreateManyInput[] = input.questions.map(
        ({ domain, level, active, question: q }) => ({
          domain,
          level,
          active,
          subtopic: q.topic ?? null,
          kind: q.kind,
          promptEn: q.promptEn,
          explanationEn: q.explanationEn ?? null,
          options: q.options.map((o) => ({ labelEn: o.labelEn, correct: o.correct })),
        }),
      );
      const added = (await tx.placementQuestion.createMany({ data })).count;
      await this.audit.log(
        {
          actorId,
          action: 'placement.imported',
          entityType: 'PlacementQuestion',
          metadata: { mode: input.mode, domains, added, removed },
        },
        tx,
      );
      return { added, removed };
    });
  }

  async setActive(
    id: string,
    active: boolean,
    actorId: string,
  ): Promise<AdminPlacementQuestionDto> {
    const { count } = await this.prisma.placementQuestion.updateMany({ where: { id }, data: { active } });
    const q = count ? await this.prisma.placementQuestion.findUnique({ where: { id } }) : null;
    if (!q) throw new NotFoundException('Question not found');
    await this.audit.log({
      actorId,
      action: active ? 'placement.question_activated' : 'placement.question_deactivated',
      entityType: 'PlacementQuestion',
      entityId: id,
    });
    return toDto(q);
  }

  async delete(id: string, actorId: string): Promise<void> {
    const { count } = await this.prisma.placementQuestion.deleteMany({ where: { id } });
    if (!count) throw new NotFoundException('Question not found');
    await this.audit.log({
      actorId,
      action: 'placement.question_deleted',
      entityType: 'PlacementQuestion',
      entityId: id,
    });
  }
}
