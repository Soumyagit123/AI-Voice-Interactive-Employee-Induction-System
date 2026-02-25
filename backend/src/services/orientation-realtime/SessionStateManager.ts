/**
 * Session State Manager for HR Orientation Voice Agent
 * Manages orientation progress, Q&A history, and section completion status
 * Now supports dynamic content from database templates
 */

import { getPrismaClient } from '../../core/database/prisma-client';

export interface OrientationSectionState {
  id: string;
  title: string;
  completed: boolean;
  slideUrl: string;
  content: string;
  mediaType: string;
}

export interface QAHistoryEntry {
  question: string;
  answer: string;
  sources: string[];
  timestamp: Date;
}

export interface OrientationSessionState {
  sessionId: string;
  employeeId: string;
  employeeName: string;
  templateId: string | null;
  currentSectionIndex: number;
  sections: OrientationSectionState[];
  qaHistory: QAHistoryEntry[];
  startedAt: Date;
  completedAt: Date | null;
  status: 'not_started' | 'in_progress' | 'completed' | 'abandoned';
  totalDurationSeconds: number;
}

// Default fallback sections (used if no template found in database)
const DEFAULT_SECTIONS: Omit<OrientationSectionState, 'completed'>[] = [
  {
    id: 'company-overview',
    title: 'Company Overview',
    slideUrl: '',
    mediaType: 'image',
    content: `Welcome to our company! Let me tell you about who we are and what we do.

Our company was founded with a mission to innovate and create value for our customers. We operate in multiple markets and have a team of dedicated professionals working together to achieve our goals.

Our core values include:
- Excellence in everything we do
- Respect for our colleagues and customers
- Innovation and continuous improvement
- Integrity in all our dealings
- Collaboration and teamwork`,
  },
  {
    id: 'workplace-policies',
    title: 'Workplace Policies',
    slideUrl: '',
    mediaType: 'image',
    content: `Now let's discuss our workplace policies that help maintain a productive and respectful environment.

Work Hours:
- Standard work hours are 9 AM to 6 PM, Monday through Friday
- Flexible working arrangements may be available based on role and manager approval

Code of Conduct:
- Treat all colleagues with respect and professionalism
- Maintain confidentiality of company information
- Follow safety protocols and guidelines`,
  },
  {
    id: 'leave-policies',
    title: 'Leave Policies',
    slideUrl: '',
    mediaType: 'image',
    content: `Understanding your leave entitlements is important for work-life balance.

Annual Leave:
- Full-time employees receive paid annual leave per year
- Request leave through our HR portal in advance

Sick Leave:
- Paid sick leave available per year
- Notify your manager as early as possible if you're unwell`,
  },
  {
    id: 'benefits-compensation',
    title: 'Benefits & Compensation',
    slideUrl: '',
    mediaType: 'image',
    content: `We offer a comprehensive benefits package to support your wellbeing.

Health Benefits:
- Medical insurance for you and your dependents
- Mental health support and counseling services

Financial Benefits:
- Competitive base salary with annual reviews
- Performance bonus program`,
  },
  {
    id: 'resources-support',
    title: 'Resources & Support',
    slideUrl: '',
    mediaType: 'image',
    content: `You have many resources available to help you succeed in your role.

HR Support:
- HR team is available for any employment-related questions
- Contact HR via email or through the HR portal

IT Support:
- IT helpdesk for technical issues
- Equipment and software requests through IT portal`,
  },
];

/**
 * Manages session state for orientation voice agent
 */
export class SessionStateManager {
  private sessions: Map<string, OrientationSessionState> = new Map();

  /**
   * Fetch template sections from database
   * Priority: 1) Exact department+role match, 2) Department only, 3) Role only, 4) Default template
   */
  private async fetchTemplateFromDB(
    department?: string,
    roleType?: string
  ): Promise<{ templateId: string; sections: Omit<OrientationSectionState, 'completed'>[] } | null> {
    try {
      const prisma = getPrismaClient();

      let template = null;

      // If department or role provided, try to find specific match first
      if (department || roleType) {
        // Try exact match first
        if (department && roleType) {
          template = await prisma.orientation_templates.findFirst({
            where: {
              is_active: true,
              department: department,
              role_type: roleType,
            },
            include: {
              template_sections: {
                where: { is_active: true },
                orderBy: { section_order: 'asc' },
              },
            },
          });
        }

        // Try department-only match
        if (!template && department) {
          template = await prisma.orientation_templates.findFirst({
            where: {
              is_active: true,
              department: department,
              role_type: null,
            },
            include: {
              template_sections: {
                where: { is_active: true },
                orderBy: { section_order: 'asc' },
              },
            },
          });
        }

        // Try role-only match
        if (!template && roleType) {
          template = await prisma.orientation_templates.findFirst({
            where: {
              is_active: true,
              department: null,
              role_type: roleType,
            },
            include: {
              template_sections: {
                where: { is_active: true },
                orderBy: { section_order: 'asc' },
              },
            },
          });
        }
      }

      // Fall back to default template (the one admin selected)
      if (!template) {
        template = await prisma.orientation_templates.findFirst({
          where: {
            is_active: true,
            is_default: true,
          },
          include: {
            template_sections: {
              where: { is_active: true },
              orderBy: { section_order: 'asc' },
            },
          },
        });

        if (template) {
          console.log(`📋 Using admin-selected default template: ${template.name}`);
        }
      }

      if (!template || template.template_sections.length === 0) {
        console.log('📋 No template found in database, using hardcoded defaults');
        return null;
      }

      console.log(`📋 Found template: ${template.name} (id: ${template.id}) with ${template.template_sections.length} sections`);

      const sections = template.template_sections.map((s) => ({
        id: s.id,
        title: s.title,
        slideUrl: s.media_url || '',
        mediaType: s.media_type,
        content: s.spoken_text,
      }));

      return { templateId: template.id, sections };
    } catch (error) {
      console.error('Error fetching template from database:', error);
      return null;
    }
  }

  /**
   * Create a new orientation session
   */
  async createSession(
    sessionId: string,
    employeeId: string,
    employeeName: string,
    department?: string,
    roleType?: string
  ): Promise<OrientationSessionState> {
    // Try to fetch template from database
    const dbTemplate = await this.fetchTemplateFromDB(department, roleType);

    const sections = dbTemplate?.sections || DEFAULT_SECTIONS;

    const session: OrientationSessionState = {
      sessionId,
      employeeId,
      employeeName,
      templateId: dbTemplate?.templateId || null,
      currentSectionIndex: 0,
      sections: sections.map((s) => ({ ...s, completed: false })),
      qaHistory: [],
      startedAt: new Date(),
      completedAt: null,
      status: 'in_progress',
      totalDurationSeconds: 0,
    };

    this.sessions.set(sessionId, session);
    console.log(`📋 Created orientation session: ${sessionId} for ${employeeName}`);
    console.log(`   Template: ${dbTemplate?.templateId || 'Default'}`);
    console.log(`   Sections: ${session.sections.length}`);

    return session;
  }

  /**
   * Get session by ID
   */
  getSession(sessionId: string): OrientationSessionState | undefined {
    return this.sessions.get(sessionId);
  }

  /**
   * Get current section
   */
  getCurrentSection(sessionId: string): OrientationSectionState | null {
    const session = this.sessions.get(sessionId);
    if (!session) return null;

    if (session.currentSectionIndex >= session.sections.length) {
      return null; // All sections completed
    }

    return session.sections[session.currentSectionIndex];
  }

  /**
   * Advance to next section
   */
  advanceToNextSection(sessionId: string): {
    section: OrientationSectionState | null;
    isLast: boolean;
    progress: number;
  } {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return { section: null, isLast: false, progress: 0 };
    }

    // Mark current section as completed
    if (session.currentSectionIndex < session.sections.length) {
      session.sections[session.currentSectionIndex].completed = true;
    }

    // Move to next section
    session.currentSectionIndex++;

    const isLast = session.currentSectionIndex >= session.sections.length;
    const progress = Math.round(
      (session.currentSectionIndex / session.sections.length) * 100
    );

    if (isLast) {
      return { section: null, isLast: true, progress: 100 };
    }

    const nextSection = session.sections[session.currentSectionIndex];
    console.log(`📋 Advanced to section ${session.currentSectionIndex + 1}: ${nextSection.title}`);

    return { section: nextSection, isLast: false, progress };
  }

  /**
   * Add Q&A entry to history
   */
  addQAHistory(
    sessionId: string,
    question: string,
    answer: string,
    sources: string[] = []
  ): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    session.qaHistory.push({
      question,
      answer,
      sources,
      timestamp: new Date(),
    });

    console.log(`📋 Added Q&A to history. Total Q&A: ${session.qaHistory.length}`);
  }

  /**
   * Mark orientation as complete
   */
  markComplete(sessionId: string): {
    summary: string;
    duration: number;
    questionsAsked: number;
  } {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return { summary: '', duration: 0, questionsAsked: 0 };
    }

    session.status = 'completed';
    session.completedAt = new Date();
    session.totalDurationSeconds = Math.round(
      (session.completedAt.getTime() - session.startedAt.getTime()) / 1000
    );

    // Mark all sections as completed
    session.sections.forEach((s) => (s.completed = true));

    const summary = `Orientation completed! You covered ${session.sections.length} sections and asked ${session.qaHistory.length} questions.`;

    console.log(`✅ Orientation completed: ${sessionId}`);
    console.log(`   Duration: ${session.totalDurationSeconds}s`);
    console.log(`   Questions asked: ${session.qaHistory.length}`);

    return {
      summary,
      duration: session.totalDurationSeconds,
      questionsAsked: session.qaHistory.length,
    };
  }

  /**
   * Get session progress
   */
  getProgress(sessionId: string): {
    currentSection: number;
    totalSections: number;
    percentage: number;
    sectionsCompleted: string[];
  } {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return {
        currentSection: 0,
        totalSections: 0,
        percentage: 0,
        sectionsCompleted: [],
      };
    }

    const completedSections = session.sections
      .filter((s) => s.completed)
      .map((s) => s.title);

    return {
      currentSection: session.currentSectionIndex + 1,
      totalSections: session.sections.length,
      percentage: Math.round(
        (session.currentSectionIndex / session.sections.length) * 100
      ),
      sectionsCompleted: completedSections,
    };
  }

  /**
   * Close and cleanup session
   */
  closeSession(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session && session.status === 'in_progress') {
      session.status = 'abandoned';
    }
    this.sessions.delete(sessionId);
    console.log(`📋 Session closed: ${sessionId}`);
  }

  /**
   * Get all active sessions (for monitoring)
   */
  getActiveSessions(): OrientationSessionState[] {
    return Array.from(this.sessions.values()).filter(
      (s) => s.status === 'in_progress'
    );
  }
}

// Export singleton instance
export const sessionStateManager = new SessionStateManager();
