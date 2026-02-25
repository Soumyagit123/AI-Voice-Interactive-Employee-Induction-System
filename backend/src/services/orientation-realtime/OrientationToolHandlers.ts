/**
 * Tool Handlers for HR Orientation Voice Agent
 * Implements tools for RAG queries, section management, and completion tracking
 *
 * OPTIMIZED: Minimal tool calls for smooth, uninterrupted speech flow
 */

import { vectorStoreService } from '../../core/services/VectorStoreService';
import {
  sessionStateManager,
  OrientationSectionState,
} from './SessionStateManager';
import { sectionContentTracker } from './SectionContentTracker';
import { WebSocket } from 'ws';

export interface ToolResult {
  success: boolean;
  data?: any;
  error?: string;
}

export interface KnowledgeBaseResult {
  answer: string;
  sources: Array<{
    title: string;
    content: string;
    similarity: number;
  }>;
}

export interface SectionResult {
  sectionId: string;
  title: string;
  content: string;
  slideUrl: string;
  mediaType: string;
  sectionNumber: number;
  totalSections: number;
}

export interface AdvanceSectionResult {
  section: SectionResult | null;
  isLast: boolean;
  progress: number;
}

export interface CompletionResult {
  summary: string;
  duration: number;
  questionsAsked: number;
  sectionsCompleted: number;
}

/**
 * Tool definitions for OpenAI Realtime API
 * SIMPLIFIED: Only essential tools to minimize interruptions
 */
export const ORIENTATION_TOOLS = [
  {
    type: 'function',
    name: 'query_knowledge_base',
    description:
      'Search the HR knowledge base to answer employee questions. Use ONLY when the employee asks a specific question. After answering, continue with any remaining section content.',
    parameters: {
      type: 'object',
      properties: {
        question: {
          type: 'string',
          description: 'The employee question to search for',
        },
      },
      required: ['question'],
    },
  },
  {
    type: 'function',
    name: 'get_current_section',
    description:
      'Get the current orientation section to present. Call this ONCE at the start after your introduction, and the system will track content automatically.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    type: 'function',
    name: 'section_complete_ready_to_advance',
    description:
      'Call this when you have finished speaking ALL the section content. You do NOT need to ask for questions after every section - just finish the content, pause briefly, and if the user does not have a question, call this to move on. Save Q&A for the end of the orientation.',
    parameters: {
      type: 'object',
      properties: {
        spokenSummary: {
          type: 'string',
          description: 'Brief summary of what you covered in this section (for logging)',
        },
      },
      required: [],
    },
  },
  {
    type: 'function',
    name: 'get_section_content_reminder',
    description:
      'Use this ONLY if you were interrupted and need to remember what content remains in the current section. Returns the remaining content you need to speak.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    type: 'function',
    name: 'mark_content_progress',
    description:
      'Call this AFTER you finish speaking a significant portion of content (every 2-3 sentences or bullet points). This tracks your progress so you can resume correctly if interrupted. Also call this when you finish ALL content before advancing.',
    parameters: {
      type: 'object',
      properties: {
        pointsSpoken: {
          type: 'number',
          description: 'How many content points/paragraphs you have spoken so far in this section (1, 2, 3, etc.)',
        },
        finishedAll: {
          type: 'boolean',
          description: 'Set to true ONLY when you have spoken ALL the section content completely',
        },
      },
      required: ['pointsSpoken'],
    },
  },
  {
    type: 'function',
    name: 'begin_closing_sequence',
    description:
      'Call this when ALL sections are complete and you want to start the closing. This will guide you through final questions and conclusion. You MUST speak the full conclusion before the session ends.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    type: 'function',
    name: 'confirm_final_questions_asked',
    description:
      'Call this after asking for final questions. Use "has_question" if user asks something (then answer it and ask again). Use "no_questions" when user says no OR after 15-20 seconds of silence. This unlocks the farewell phase.',
    parameters: {
      type: 'object',
      properties: {
        userResponse: {
          type: 'string',
          enum: ['has_question', 'no_questions'],
          description: '"has_question" if user asks something, "no_questions" if user says no or is silent for 15-20 seconds',
        },
      },
      required: ['userResponse'],
    },
  },
  {
    type: 'function',
    name: 'mark_orientation_complete',
    description:
      'FINAL STEP: Call this ONLY AFTER you have: 1) Completed all sections, 2) Asked for final questions 2-3 times, 3) FULLY SPOKEN your complete farewell/conclusion speech. The session will end after this call, so make sure you have said everything!',
    parameters: {
      type: 'object',
      properties: {
        farewellSpoken: {
          type: 'boolean',
          description: 'Confirm you have fully spoken your farewell message',
        },
      },
      required: ['farewellSpoken'],
    },
  },
];

/**
 * Handles tool execution for the orientation voice agent
 */
export class OrientationToolHandlers {
  private clientWs: WebSocket | null = null;
  private sessionId: string | null = null;
  private currentSectionId: string | null = null;
  private pendingSection: {
    sectionId: string;
    title: string;
    slideUrl: string;
    mediaType: string;
    progress: number;
    sectionNumber: number;
    totalSections: number;
  } | null = null;
  private currentDisplayedSection: number = 0;

  // Closing sequence tracking
  private closingSequenceStarted: boolean = false;
  private finalQuestionsAskCount: number = 0;
  private canMarkComplete: boolean = false;
  private finalQAPhase: 'asking' | 'waiting_for_silence' | 'ready_for_farewell' = 'asking';
  private lastQuestionTime: number = 0;
  private silenceCheckTimeout: NodeJS.Timeout | null = null;

  // Section timing protection - prevents rapid section changes
  private lastSectionChangeTime: number = 0;
  private readonly MIN_SECTION_DURATION_MS = 5000; // Minimum 5 seconds per section
  private sectionReadyToShow: boolean = false; // Flag to control when slide can be shown

  /**
   * Set the client WebSocket for sending events
   */
  setClientConnection(ws: WebSocket, sessionId: string): void {
    this.clientWs = ws;
    this.sessionId = sessionId;
    this.pendingSection = null;
    this.currentDisplayedSection = 0;
    this.currentSectionId = null;
    this.closingSequenceStarted = false;
    this.finalQuestionsAskCount = 0;
    this.canMarkComplete = false;
    sectionContentTracker.resetSession(sessionId);
  }

  /**
   * Get pending section data
   */
  getPendingSection() {
    return this.pendingSection;
  }

  /**
   * Send pending section to client when Pari starts speaking
   * PROTECTED: Only sends when sectionReadyToShow flag is set (after tool response processed)
   */
  sendPendingSectionToClient(): boolean {
    // Only show slide if explicitly marked ready (prevents showing during welcome/transition speech)
    if (!this.sectionReadyToShow) {
      return false;
    }

    if (this.pendingSection && this.pendingSection.sectionNumber !== this.currentDisplayedSection) {
      const now = Date.now();
      const timeSinceLastChange = now - this.lastSectionChangeTime;

      // Enforce minimum section duration for ALL section changes (including first)
      if (this.lastSectionChangeTime > 0 && timeSinceLastChange < this.MIN_SECTION_DURATION_MS) {
        console.log(`⏳ Section change blocked - only ${timeSinceLastChange}ms since last change (min: ${this.MIN_SECTION_DURATION_MS}ms)`);
        return false;
      }

      this.notifyClient('section_changed', this.pendingSection);
      this.currentDisplayedSection = this.pendingSection.sectionNumber;
      this.lastSectionChangeTime = now;
      this.sectionReadyToShow = false; // Reset flag after showing
      console.log(`📺 Slide updated to section ${this.pendingSection.sectionNumber}: ${this.pendingSection.title}`);
      return true;
    }
    return false;
  }

  /**
   * Mark that the next section slide is ready to be shown
   * Called when Pari actually starts speaking the section content
   */
  markSectionReadyToShow(): void {
    this.sectionReadyToShow = true;
    console.log(`🎬 Section marked ready to show`);
  }

  /**
   * Initialize session timing - called when welcome speech starts
   * This ensures the first section change also respects the timing protection
   */
  initializeSessionTiming(): void {
    this.lastSectionChangeTime = Date.now();
    console.log(`⏱️ Session timing initialized - welcome speech started`);
  }

  /**
   * Reset state for new session
   */
  resetState(): void {
    this.pendingSection = null;
    this.currentDisplayedSection = 0;
    this.currentSectionId = null;
    this.closingSequenceStarted = false;
    this.finalQuestionsAskCount = 0;
    this.canMarkComplete = false;
    this.finalQAPhase = 'asking';
    this.lastQuestionTime = 0;
    this.lastSectionChangeTime = 0;
    this.sectionReadyToShow = false;
    if (this.silenceCheckTimeout) {
      clearTimeout(this.silenceCheckTimeout);
      this.silenceCheckTimeout = null;
    }
    if (this.sessionId) {
      sectionContentTracker.resetSession(this.sessionId);
    }
  }

  /**
   * Send event to client
   */
  private notifyClient(eventType: string, data: any): void {
    if (this.clientWs && this.clientWs.readyState === WebSocket.OPEN) {
      this.clientWs.send(
        JSON.stringify({
          type: eventType,
          ...data,
          timestamp: new Date().toISOString(),
        })
      );
    }
  }

  /**
   * Execute a tool by name
   */
  async executeTool(
    toolName: string,
    args: Record<string, any>,
    sessionId: string
  ): Promise<ToolResult> {
    console.log(`🔧 Executing tool: ${toolName}`, args);

    try {
      switch (toolName) {
        case 'query_knowledge_base':
          return await this.queryKnowledgeBase(args.question, sessionId);

        case 'get_current_section':
          return this.getCurrentSection(sessionId);

        case 'section_complete_ready_to_advance':
          return this.sectionCompleteAndAdvance(sessionId, args.spokenSummary, args.confirmedNoQuestions);

        case 'get_section_content_reminder':
          return this.getSectionContentReminder(sessionId);

        case 'mark_content_progress':
          return this.markContentProgress(sessionId, args.pointsSpoken, args.finishedAll);

        case 'begin_closing_sequence':
          return this.beginClosingSequence(sessionId);

        case 'confirm_final_questions_asked':
          return this.confirmFinalQuestionsAsked(sessionId, args.userResponse);

        case 'mark_orientation_complete':
          return this.markOrientationComplete(sessionId, args.farewellSpoken);

        // Legacy support for old tool names
        case 'advance_to_next_section':
          return this.sectionCompleteAndAdvance(sessionId, '');

        case 'mark_content_spoken':
          // Auto-mark all as spoken if old tool is called
          if (this.currentSectionId) {
            sectionContentTracker.markSectionComplete(sessionId, this.currentSectionId);
          }
          return { success: true, data: { message: 'Content marked' } };

        case 'get_remaining_content':
          return this.getSectionContentReminder(sessionId);

        default:
          return {
            success: false,
            error: `Unknown tool: ${toolName}`,
          };
      }
    } catch (error) {
      console.error(`❌ Tool execution error for ${toolName}:`, error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Query the HR knowledge base using RAG
   */
  async queryKnowledgeBase(
    question: string,
    sessionId: string
  ): Promise<ToolResult> {
    console.log(`🔍 Searching knowledge base for: "${question}"`);

    try {
      const results = await vectorStoreService.searchKnowledgeBase(question, 3);

      if (!results || (results as any[]).length === 0) {
        // Get remaining content to remind Pari to continue
        const remaining = this.currentSectionId
          ? sectionContentTracker.getRemainingContentFormatted(sessionId, this.currentSectionId)
          : '';

        return {
          success: true,
          data: {
            answer: "I don't have specific information about that in our knowledge base. Please check with HR directly for more details.",
            sources: [],
            continueWith: remaining || 'Continue with the section content.',
          },
        };
      }

      const sources = (results as any[]).map((doc: any) => ({
        title: doc.title || 'HR Document',
        content: doc.content,
        similarity: doc.similarity,
      }));

      const contextForAgent = sources
        .map((s, i) => `[Source ${i + 1}: ${s.title}]\n${s.content}`)
        .join('\n\n---\n\n');

      sessionStateManager.addQAHistory(
        sessionId,
        question,
        'Answered from knowledge base',
        sources.map((s) => s.title)
      );

      this.notifyClient('sources_found', {
        sources: sources.map((s) => s.title),
        question,
      });

      // Get remaining content to remind Pari to continue after answering
      const remaining = this.currentSectionId
        ? sectionContentTracker.getRemainingContentFormatted(sessionId, this.currentSectionId)
        : '';

      console.log(`✅ Found ${sources.length} relevant sources`);

      return {
        success: true,
        data: {
          context: contextForAgent,
          sources,
          instruction: 'Answer the question using this information, then CONTINUE with the remaining section content below.',
          continueWith: remaining || 'Continue with the section.',
        },
      };
    } catch (error) {
      console.error('❌ Knowledge base search error:', error);
      return {
        success: false,
        error: 'Failed to search knowledge base',
      };
    }
  }

  /**
   * Get the current section to present
   */
  getCurrentSection(sessionId: string): ToolResult {
    const section = sessionStateManager.getCurrentSection(sessionId);
    const session = sessionStateManager.getSession(sessionId);

    if (!section || !session) {
      return {
        success: false,
        error: 'No current section available or session not found',
      };
    }

    // Initialize content tracking
    sectionContentTracker.initializeSection(
      sessionId,
      section.id,
      section.title,
      section.content
    );

    this.currentSectionId = section.id;

    const sectionData: SectionResult = {
      sectionId: section.id,
      title: section.title,
      content: section.content,
      slideUrl: section.slideUrl,
      mediaType: section.mediaType,
      sectionNumber: session.currentSectionIndex + 1,
      totalSections: session.sections.length,
    };

    // Store pending section for slide sync
    this.pendingSection = {
      sectionId: section.id,
      title: section.title,
      slideUrl: section.slideUrl,
      mediaType: section.mediaType,
      progress: Math.round(
        ((session.currentSectionIndex + 1) / session.sections.length) * 100
      ),
      sectionNumber: session.currentSectionIndex + 1,
      totalSections: session.sections.length,
    };

    // Mark section ready to show - slide will change when Pari starts speaking
    this.sectionReadyToShow = true;

    console.log(
      `📋 Section ${session.currentSectionIndex + 1}/${session.sections.length}: ${section.title}`
    );

    const totalPoints = sectionContentTracker.getSectionProgress(sessionId, section.id)?.contentPoints.length || 1;

    // Generate intro phrase for the first section
    const introPhrases = [
      `Let's start with ${section.title}.`,
      `First, I'd like to talk about ${section.title}.`,
      `To begin, let's cover ${section.title}.`,
      `Our first topic is ${section.title}.`,
      `Let me start by telling you about ${section.title}.`,
    ];
    const randomIntro = introPhrases[Math.floor(Math.random() * introPhrases.length)];

    return {
      success: true,
      data: {
        ...sectionData,
        totalContentPoints: totalPoints,
        introPhrase: randomIntro,
        instruction: `
=== START FIRST SECTION ===
First, say this introduction naturally:
"${randomIntro}"

=== THEN SPEAK THE SECTION CONTENT ===
Topic: "${section.title}"

${section.content}

---
RULES:
1. Start with the intro phrase above
2. Then speak ALL the content continuously
3. IGNORE any background noise - keep speaking
4. Only stop for CLEAR questions ("What about...?", "How do I...?")
5. After finishing ALL content, call: mark_content_progress(pointsSpoken: ${totalPoints}, finishedAll: true)
6. Then call: section_complete_ready_to_advance

If interrupted by a question:
- Answer the question
- Call get_section_content_reminder to see remaining content
- Continue from where you stopped

The system will BLOCK you from advancing until all ${totalPoints} content points are spoken!`,
      },
    };
  }

  /**
   * Mark content progress - tracks how much has been spoken
   */
  markContentProgress(sessionId: string, pointsSpoken: number, finishedAll?: boolean): ToolResult {
    if (!this.currentSectionId) {
      return {
        success: false,
        error: 'No active section. Call get_current_section first.',
      };
    }

    const progress = sectionContentTracker.getSectionProgress(sessionId, this.currentSectionId);

    if (!progress) {
      return {
        success: false,
        error: 'Section not initialized.',
      };
    }

    // Mark points as spoken up to the given index
    const indexToMark = Math.min(pointsSpoken - 1, progress.contentPoints.length - 1);
    sectionContentTracker.markPointsSpokenUpTo(sessionId, this.currentSectionId, indexToMark);

    // If finished all, mark complete
    if (finishedAll) {
      sectionContentTracker.markSectionComplete(sessionId, this.currentSectionId);
      console.log(`✅ All content marked as spoken for section`);

      return {
        success: true,
        data: {
          message: 'All content spoken! You can now advance to the next section.',
          canAdvance: true,
          status: sectionContentTracker.getCompletionStatus(sessionId, this.currentSectionId),
        },
      };
    }

    // Return status and remaining content
    const remaining = sectionContentTracker.getUnspokenContent(sessionId, this.currentSectionId);
    const status = sectionContentTracker.getCompletionStatus(sessionId, this.currentSectionId);

    console.log(`📊 Progress update: ${status}`);

    return {
      success: true,
      data: {
        status,
        remainingPoints: remaining.length,
        canAdvance: remaining.length === 0,
        message: remaining.length === 0
          ? 'All content spoken! You can now advance.'
          : `${remaining.length} points remaining. Continue speaking the content.`,
      },
    };
  }

  /**
   * Get reminder of remaining content (for after interruptions)
   */
  getSectionContentReminder(sessionId: string): ToolResult {
    if (!this.currentSectionId) {
      return {
        success: false,
        error: 'No active section. Call get_current_section first.',
      };
    }

    const progress = sectionContentTracker.getSectionProgress(sessionId, this.currentSectionId);

    if (!progress) {
      // Return original section content
      const section = sessionStateManager.getCurrentSection(sessionId);
      return {
        success: true,
        data: {
          content: section?.content || 'Continue with the section.',
          instruction: 'Continue speaking the section content.',
        },
      };
    }

    const remaining = sectionContentTracker.getUnspokenContent(sessionId, this.currentSectionId);

    if (remaining.length === 0) {
      return {
        success: true,
        data: {
          message: 'You have covered all the section content!',
          instruction: 'Ask if they have questions, then call section_complete_ready_to_advance.',
          canAdvance: true,
        },
      };
    }

    const remainingText = remaining.map(p => p.text).join('\n\n');

    return {
      success: true,
      data: {
        remainingContent: remainingText,
        instruction: `Continue speaking from where you left off:\n\n${remainingText}\n\nAfter finishing, ask about questions.`,
      },
    };
  }

  /**
   * Mark section complete and advance to next
   */
  sectionCompleteAndAdvance(sessionId: string, spokenSummary?: string, confirmedNoQuestions?: boolean): ToolResult {
    // TIME PROTECTION: Prevent rapid section advances
    const now = Date.now();
    const timeSinceLastChange = now - this.lastSectionChangeTime;
    if (this.lastSectionChangeTime > 0 && timeSinceLastChange < this.MIN_SECTION_DURATION_MS) {
      console.log(`⏳ BLOCKED: Section advance too fast - only ${timeSinceLastChange}ms elapsed (min: ${this.MIN_SECTION_DURATION_MS}ms)`);
      return {
        success: false,
        error: `Please continue speaking the current section content. You cannot advance this quickly.`,
        data: {
          timeElapsed: timeSinceLastChange,
          minRequired: this.MIN_SECTION_DURATION_MS,
          instruction: 'Continue speaking the current section content. Do not try to advance until you have fully covered all the material.',
        },
      };
    }

    // CRITICAL: Check if all content has been spoken before allowing advance
    if (this.currentSectionId) {
      const progress = sectionContentTracker.getSectionProgress(sessionId, this.currentSectionId);

      if (progress && !progress.isComplete) {
        // Content not fully spoken - DO NOT advance
        const unspoken = sectionContentTracker.getUnspokenContent(sessionId, this.currentSectionId);
        const remainingText = unspoken.map(p => p.text).join('\n\n');

        console.log(`⚠️ BLOCKED: Attempted to advance but ${unspoken.length} content points not yet spoken`);

        return {
          success: false,
          error: 'You have not finished speaking all the section content yet!',
          data: {
            remainingPoints: unspoken.length,
            totalPoints: progress.contentPoints.length,
            spokenPoints: progress.contentPoints.length - unspoken.length,
            instruction: `You MUST speak all the remaining content before moving on. Here's what you still need to cover:\n\n${remainingText}\n\nContinue speaking from where you left off. Do NOT advance until you've covered everything.`,
            remainingContent: remainingText,
          },
        };
      }
    }

    // Mark current section as complete (all content verified spoken)
    if (this.currentSectionId) {
      sectionContentTracker.markSectionComplete(sessionId, this.currentSectionId);
      console.log(`✅ Section completed: ${spokenSummary || this.currentSectionId}`);
    }

    const result = sessionStateManager.advanceToNextSection(sessionId);
    const session = sessionStateManager.getSession(sessionId);

    if (result.isLast) {
      this.pendingSection = null;
      this.currentSectionId = null;

      this.notifyClient('all_sections_complete', {
        progress: 100,
        message: 'All orientation sections have been completed',
      });

      return {
        success: true,
        data: {
          section: null,
          isLast: true,
          progress: 100,
          instruction: `
All sections are now complete! 🎉

NOW call begin_closing_sequence to start the proper closing flow.

This will guide you through:
1. Summarizing what you covered
2. Asking for final questions (2-3 times)
3. Delivering your farewell speech
4. Marking the orientation complete

DO NOT call mark_orientation_complete directly - use begin_closing_sequence first!`,
        },
      };
    }

    if (!result.section || !session) {
      return {
        success: false,
        error: 'Failed to advance to next section',
      };
    }

    // Initialize tracking for new section
    sectionContentTracker.initializeSection(
      sessionId,
      result.section.id,
      result.section.title,
      result.section.content
    );

    this.currentSectionId = result.section.id;

    const sectionData: SectionResult = {
      sectionId: result.section.id,
      title: result.section.title,
      content: result.section.content,
      slideUrl: result.section.slideUrl,
      mediaType: result.section.mediaType,
      sectionNumber: session.currentSectionIndex + 1,
      totalSections: session.sections.length,
    };

    this.pendingSection = {
      sectionId: result.section.id,
      title: result.section.title,
      slideUrl: result.section.slideUrl,
      mediaType: result.section.mediaType,
      progress: result.progress,
      sectionNumber: session.currentSectionIndex + 1,
      totalSections: session.sections.length,
    };

    // Mark section ready to show - slide will change when Pari starts speaking
    this.sectionReadyToShow = true;

    console.log(
      `📋 Next section ${session.currentSectionIndex + 1}/${session.sections.length}: ${result.section.title}`
    );

    const totalPoints = sectionContentTracker.getSectionProgress(sessionId, result.section.id)?.contentPoints.length || 1;

    // Generate natural transition phrases
    const transitionPhrases = [
      `Alright, now let's move on to ${result.section.title}.`,
      `Great! Next up, let's talk about ${result.section.title}.`,
      `Okay, moving forward - let's discuss ${result.section.title}.`,
      `Perfect! Now I'd like to cover ${result.section.title}.`,
      `So, the next important topic is ${result.section.title}.`,
    ];
    const randomTransition = transitionPhrases[Math.floor(Math.random() * transitionPhrases.length)];

    return {
      success: true,
      data: {
        ...sectionData,
        isLast: result.isLast,
        progress: result.progress,
        totalContentPoints: totalPoints,
        transitionPhrase: randomTransition,
        instruction: `
=== NATURAL TRANSITION ===
First, say this transition phrase naturally:
"${randomTransition}"

=== THEN SPEAK THE SECTION CONTENT ===
Topic: "${result.section.title}"

${result.section.content}

---
RULES:
1. Start with the transition phrase above
2. Then speak ALL content continuously - IGNORE background noise
3. After ALL content: call mark_content_progress(pointsSpoken: ${totalPoints}, finishedAll: true)
4. Then call section_complete_ready_to_advance

System will BLOCK advancing until all content is spoken!`,
      },
    };
  }

  /**
   * Begin the closing sequence - guides through final questions and conclusion
   */
  beginClosingSequence(sessionId: string): ToolResult {
    this.closingSequenceStarted = true;
    this.finalQuestionsAskCount = 0;
    this.canMarkComplete = false;
    this.finalQAPhase = 'asking';
    this.lastQuestionTime = Date.now();

    console.log(`🎬 Beginning closing sequence for session: ${sessionId}`);

    // Notify client we're in closing phase
    this.notifyClient('closing_sequence_started', {
      message: 'Orientation entering closing phase - final Q&A',
    });

    return {
      success: true,
      data: {
        phase: 'closing_started',
        instruction: `
CLOSING SEQUENCE - Follow these steps carefully:

STEP 1: Summarize what you covered (SPEAK THIS NOW)
"That wraps up all our orientation topics! Today we covered [list the main topics you discussed briefly - company culture, benefits, policies, etc.]."

STEP 2: Ask for final questions (SPEAK THIS AFTER SUMMARY)
"Now, before we wrap up, I want to make sure all your questions are answered. Do you have any questions about anything we covered today? Feel free to ask about any topic - whether it's about benefits, policies, your team, or anything else!"

IMPORTANT: After asking, WAIT and LISTEN for their response:
- If they ask a question → Answer it using query_knowledge_base, then ask "Great question! Any other questions?"
- If they say "no" or stay silent → Call confirm_final_questions_asked(userResponse: "no_questions")
- Give them TIME to think (at least 10-15 seconds of silence before assuming no questions)

DO NOT rush through this - the Q&A is important for the employee!`,
      },
    };
  }

  /**
   * Track final questions - handles Q&A flow before farewell
   */
  confirmFinalQuestionsAsked(sessionId: string, userResponse: string): ToolResult {
    if (!this.closingSequenceStarted) {
      return {
        success: false,
        error: 'Must call begin_closing_sequence first before confirming questions.',
      };
    }

    const employeeName = sessionStateManager.getSession(sessionId)?.employeeName || 'there';

    if (userResponse === 'has_question') {
      // User has a question - answer it and ask again
      this.lastQuestionTime = Date.now();
      console.log(`❓ User has a final question, answering...`);

      return {
        success: true,
        data: {
          action: 'answer_question',
          phase: 'answering_question',
          instruction: `Answer their question thoroughly using query_knowledge_base if needed.

After answering, say: "I hope that helps! Do you have any other questions?"

Then WAIT for their response:
- If they ask another question → Answer it and ask again
- If they say "no" or are silent for ~15-20 seconds → Call confirm_final_questions_asked(userResponse: "no_questions")`,
        },
      };
    }

    // User said no questions or silence detected
    this.finalQuestionsAskCount++;
    this.finalQAPhase = 'ready_for_farewell';
    this.canMarkComplete = true;

    console.log(`✅ No more questions. Final Q&A complete. Ready for farewell.`);

    // Notify client we're moving to farewell
    this.notifyClient('final_qa_complete', {
      message: 'Final Q&A complete, delivering farewell',
    });

    return {
      success: true,
      data: {
        action: 'deliver_farewell',
        phase: 'farewell',
        canComplete: true,
        instruction: `
Perfect! Now deliver your COMPLETE farewell speech. This is the most important part - make it warm and memorable!

SPEAK ALL OF THIS NATURALLY (take your time, about 20-30 seconds):

"Wonderful! Well, ${employeeName}, that brings us to the end of your orientation!

I really hope you found this session helpful and that you feel more prepared for your exciting journey here with us.

Remember, the first few weeks are all about learning, exploring, and settling in. Don't hesitate to ask questions - that's what we're here for!

Your manager and team are ready to support you every step of the way. And of course, HR is always just a message away if you need anything at all.

We are truly excited to have you join our team! Welcome aboard, ${employeeName}! I wish you an amazing first day and a wonderful, fulfilling career here.

Take care, and goodbye for now! Best of luck!"

=== IMPORTANT ===
1. Speak the ENTIRE farewell message above
2. Make it sound natural and warm, not rushed
3. ONLY after you've finished speaking everything, call: mark_orientation_complete(farewellSpoken: true)
4. The session will end after that call, so make sure you've said your complete goodbye!`,
      },
    };
  }

  /**
   * Mark the orientation as complete - only works after proper closing sequence
   */
  markOrientationComplete(sessionId: string, farewellSpoken?: boolean): ToolResult {
    // Check if closing sequence was followed
    if (!this.closingSequenceStarted) {
      console.log(`⚠️ Attempted to complete without closing sequence`);
      return {
        success: false,
        error: 'You must call begin_closing_sequence first, ask for final questions, and speak your farewell before marking complete.',
        data: {
          instruction: 'Call begin_closing_sequence to start the proper closing flow.',
        },
      };
    }

    if (!this.canMarkComplete) {
      console.log(`⚠️ Attempted to complete before final Q&A phase`);
      return {
        success: false,
        error: 'You must complete the final Q&A phase first. Ask for questions and call confirm_final_questions_asked.',
        data: {
          currentPhase: this.finalQAPhase,
          instruction: 'Ask "Do you have any questions?" and then call confirm_final_questions_asked with the response.',
        },
      };
    }

    if (farewellSpoken !== true) {
      console.log(`⚠️ Attempted to complete without confirming farewell was spoken`);
      return {
        success: false,
        error: 'You must speak your complete farewell message first! Set farewellSpoken: true only after you have fully delivered your goodbye speech.',
        data: {
          instruction: `Deliver your complete farewell speech to the employee, then call this again with farewellSpoken: true.

SPEAK THIS FAREWELL NOW:
"Well, that brings us to the end of your orientation! I hope you found this helpful. Your manager and team are here to support you, and HR is always available if you need anything. We're excited to have you on the team! Welcome aboard, and best of luck! Take care, goodbye!"

Then call mark_orientation_complete(farewellSpoken: true)`,
        },
      };
    }

    // All checks passed - mark complete
    const result = sessionStateManager.markComplete(sessionId);
    const session = sessionStateManager.getSession(sessionId);

    sectionContentTracker.clearSession(sessionId);

    // Clear any pending timeouts
    if (this.silenceCheckTimeout) {
      clearTimeout(this.silenceCheckTimeout);
      this.silenceCheckTimeout = null;
    }

    this.notifyClient('orientation_completed', {
      summary: result.summary,
      duration: result.duration,
      questionsAsked: result.questionsAsked,
      sectionsCompleted: session?.sections.length || 0,
      message: 'Orientation completed successfully!',
    });

    console.log(`✅ Orientation completed for session: ${sessionId}`);
    console.log(`   Duration: ${result.duration}ms`);
    console.log(`   Questions asked: ${result.questionsAsked}`);
    console.log(`   Sections completed: ${session?.sections.length || 0}`);

    // Reset closing state
    this.closingSequenceStarted = false;
    this.finalQuestionsAskCount = 0;
    this.canMarkComplete = false;
    this.finalQAPhase = 'asking';

    return {
      success: true,
      data: {
        summary: result.summary,
        duration: result.duration,
        questionsAsked: result.questionsAsked,
        sectionsCompleted: session?.sections.length || 0,
        message: 'Orientation successfully completed! Great job! The session will now end.',
      },
    };
  }
}

// Export singleton instance
export const orientationToolHandlers = new OrientationToolHandlers();
