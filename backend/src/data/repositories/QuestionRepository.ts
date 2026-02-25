import { getPrismaClient } from '../../core/database/prisma-client';
import { OrientationQuestion } from '../../core/types';

/**
 * Repository for orientation questions using Prisma ORM
 */
export class QuestionRepository {
  private prisma = getPrismaClient();

  /**
   * Create a new question
   */
  async create(question: Partial<OrientationQuestion>): Promise<OrientationQuestion> {
    const created = await this.prisma.orientation_questions.create({
      data: question as any,
    });
    return created as OrientationQuestion;
  }

  /**
   * Get question by ID
   */
  async findById(id: string): Promise<OrientationQuestion | null> {
    try {
      const question = await this.prisma.orientation_questions.findUnique({
        where: { id },
        include: { employee: true },
      });
      return question as OrientationQuestion | null;
    } catch (error) {
      console.error('Error fetching question:', error);
      return null;
    }
  }

  /**
   * Get all questions for a session
   */
  async findBySession(sessionId: string): Promise<OrientationQuestion[]> {
    try {
      const questions = await this.prisma.orientation_questions.findMany({
        where: { session_id: sessionId },
        include: { employee: true },
        orderBy: { created_at: 'asc' },
      });
      return questions as OrientationQuestion[];
    } catch (error) {
      console.error('Error fetching session questions:', error);
      return [];
    }
  }

  /**
   * Get pending questions for a session
   */
  async findPendingBySession(sessionId: string): Promise<OrientationQuestion[]> {
    try {
      const questions = await this.prisma.orientation_questions.findMany({
        where: {
          session_id: sessionId,
          status: 'pending',
        },
        include: { employee: true },
        orderBy: { created_at: 'asc' },
      });
      return questions as OrientationQuestion[];
    } catch (error) {
      console.error('Error fetching pending questions:', error);
      return [];
    }
  }

  /**
   * Update question with answer
   */
  async answerQuestion(
    id: string,
    answerText: string,
    answerAudioUrl?: string
  ): Promise<OrientationQuestion> {
    const updated = await this.prisma.orientation_questions.update({
      where: { id },
      data: {
        answer_text: answerText,
        answer_audio_url: answerAudioUrl,
        status: 'answered',
        answered_at: new Date(),
      },
    });
    return updated as OrientationQuestion;
  }

  /**
   * Get question count for employee
   */
  async countByEmployee(employeeId: string): Promise<number> {
    try {
      const count = await this.prisma.orientation_questions.count({
        where: { employee_id: employeeId },
      });
      return count;
    } catch (error) {
      console.error('Error counting questions:', error);
      return 0;
    }
  }
}

export const questionRepository = new QuestionRepository();
