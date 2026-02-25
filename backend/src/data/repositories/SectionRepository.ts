import { getPrismaClient } from '../../core/database/prisma-client';
import { OrientationSection } from '../../core/types';

/**
 * Repository for orientation sections using Prisma ORM
 */
export class SectionRepository {
  private prisma = getPrismaClient();

  /**
   * Get all sections in order
   */
  async findAll(): Promise<OrientationSection[]> {
    try {
      const sections = await this.prisma.orientation_sections.findMany({
        orderBy: { section_number: 'asc' },
      });
      return sections as OrientationSection[];
    } catch (error) {
      console.error('Error fetching sections:', error);
      return [];
    }
  }

  /**
   * Get section by number
   */
  async findByNumber(sectionNumber: number): Promise<OrientationSection | null> {
    try {
      const section = await this.prisma.orientation_sections.findFirst({
        where: { section_number: sectionNumber },
      });
      return section as OrientationSection | null;
    } catch (error) {
      console.error('Error fetching section:', error);
      return null;
    }
  }

  /**
   * Get section by ID
   */
  async findById(id: string): Promise<OrientationSection | null> {
    try {
      const section = await this.prisma.orientation_sections.findUnique({
        where: { id },
      });
      return section as OrientationSection | null;
    } catch (error) {
      console.error('Error fetching section by ID:', error);
      return null;
    }
  }

  /**
   * Update section audio URL
   */
  async updateAudioUrl(id: string, audioUrl: string, duration: number): Promise<void> {
    await this.prisma.orientation_sections.update({
      where: { id },
      data: {
        audio_url: audioUrl,
        duration_seconds: duration,
      },
    });
  }

  /**
   * Get total sections count
   */
  async count(): Promise<number> {
    try {
      const count = await this.prisma.orientation_sections.count();
      return count;
    } catch (error) {
      console.error('Error counting sections:', error);
      return 0;
    }
  }
}

export const sectionRepository = new SectionRepository();
