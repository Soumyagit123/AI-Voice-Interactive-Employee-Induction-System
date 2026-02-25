import { getPrismaClient } from '../../core/database/prisma-client';
import { EmployeeProgress } from '../../core/types';

/**
 * Repository for employee progress tracking using Prisma ORM
 */
export class ProgressRepository {
  private prisma = getPrismaClient();

  /**
   * Create progress record
   */
  async create(progress: Partial<EmployeeProgress>): Promise<EmployeeProgress> {
    const created = await this.prisma.employee_progress.create({
      data: progress as any,
    });
    return created as EmployeeProgress;
  }

  /**
   * Get progress for employee in session
   */
  async findBySessionAndEmployee(
    sessionId: string,
    employeeId: string
  ): Promise<EmployeeProgress | null> {
    try {
      const progress = await this.prisma.employee_progress.findFirst({
        where: {
          session_id: sessionId,
          employee_id: employeeId,
        },
      });
      return progress as EmployeeProgress | null;
    } catch (error) {
      console.error('Error fetching progress:', error);
      return null;
    }
  }

  /**
   * Update progress
   */
  async update(id: string, updates: Partial<EmployeeProgress>): Promise<EmployeeProgress> {
    const updated = await this.prisma.employee_progress.update({
      where: { id },
      data: updates as any,
    });
    return updated as EmployeeProgress;
  }

  /**
   * Mark section as completed
   */
  async completeSection(id: string, sectionNumber: number): Promise<void> {
    const progress = await this.prisma.employee_progress.findUnique({
      where: { id },
      select: { completed_sections: true },
    });

    if (progress) {
      const completedSections = (progress.completed_sections as number[]) || [];
      if (!completedSections.includes(sectionNumber)) {
        completedSections.push(sectionNumber);

        await this.prisma.employee_progress.update({
          where: { id },
          data: {
            completed_sections: completedSections,
            current_section: sectionNumber + 1,
          },
        });
      }
    }
  }

  /**
   * Update completion percentage
   */
  async updateCompletionPercentage(id: string, percentage: number): Promise<void> {
    await this.prisma.employee_progress.update({
      where: { id },
      data: {
        completion_percentage: percentage,
        status: percentage === 100 ? 'completed' : 'in_progress',
        completed_at: percentage === 100 ? new Date() : null,
      },
    });
  }

  /**
   * Increment questions asked
   */
  async incrementQuestionsAsked(id: string): Promise<void> {
    const progress = await this.prisma.employee_progress.findUnique({
      where: { id },
      select: { questions_asked: true },
    });

    if (progress) {
      await this.prisma.employee_progress.update({
        where: { id },
        data: {
          questions_asked: (progress.questions_asked || 0) + 1,
        },
      });
    }
  }

  /**
   * Get all progress for session
   */
  async findBySession(sessionId: string): Promise<EmployeeProgress[]> {
    try {
      const progressList = await this.prisma.employee_progress.findMany({
        where: { session_id: sessionId },
      });
      return progressList as EmployeeProgress[];
    } catch (error) {
      console.error('Error fetching session progress:', error);
      return [];
    }
  }
}

export const progressRepository = new ProgressRepository();
