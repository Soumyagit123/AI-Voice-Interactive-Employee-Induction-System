import { getPrismaClient } from '../../core/database/prisma-client';

/**
 * Repository for orientation session operations using Prisma ORM
 */
export class SessionRepository {
  private prisma = getPrismaClient();

  async create(session: any) {
    return await this.prisma.orientation_sessions.create({
      data: {
        session_code: session.session_code || this.generateSessionCode(),
        session_date: session.session_date,
        session_time: session.session_time,
        status: session.status || 'scheduled',
        created_by: session.created_by,
      },
    });
  }

  async findById(id: string) {
    return await this.prisma.orientation_sessions.findUnique({
      where: { id },
      include: {
        session_participants: { include: { employee: true } },
        orientation_questions: true,
      },
    });
  }

  async findByCode(code: string) {
    return await this.prisma.orientation_sessions.findUnique({
      where: { session_code: code },
    });
  }

  async findAll() {
    return await this.prisma.orientation_sessions.findMany({
      orderBy: { created_at: 'desc' },
    });
  }

  async update(id: string, updates: any) {
    return await this.prisma.orientation_sessions.update({
      where: { id },
      data: updates,
    });
  }

  async addParticipant(sessionId: string, employeeId: string) {
    const participant = await this.prisma.session_participants.create({
      data: { session_id: sessionId, employee_id: employeeId },
      include: { employee: true },
    });

    await this.prisma.orientation_sessions.update({
      where: { id: sessionId },
      data: { total_employees: { increment: 1 } },
    });

    return participant;
  }

  async getParticipants(sessionId: string) {
    return await this.prisma.session_participants.findMany({
      where: { session_id: sessionId },
      include: { employee: true },
    });
  }

  async pauseSession(id: string, reason: string) {
    return await this.update(id, { is_paused: true, pause_reason: reason });
  }

  async resumeSession(id: string) {
    return await this.update(id, { is_paused: false, pause_reason: null });
  }

  async startWaitTimer(id: string, duration: number = 60) {
    return await this.update(id, {
      waiting_for_questions: true,
      wait_timer_started_at: new Date(),
      wait_timer_duration: duration,
    });
  }

  async stopWaitTimer(id: string) {
    return await this.update(id, { waiting_for_questions: false });
  }

  private generateSessionCode(): string {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    return `ORI-${year}${month}-${random}`;
  }
}

export const sessionRepository = new SessionRepository();
