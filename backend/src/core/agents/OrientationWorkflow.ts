import { Agent } from '@openai/agents';
import { pluginManager } from '../plugins/PluginManager';
import { employeeRepository } from '../../data/repositories/EmployeeRepository';
import { sessionRepository } from '../../data/repositories/SessionRepository';
import { audioService } from '../services/AudioService';
import OpenAI from 'openai';

/**
 * Orientation Workflow using OpenAI Agents SDK
 */
export class OrientationWorkflow {
  private _openai: OpenAI | null = null;

  private get openai(): OpenAI {
    if (!this._openai) {
      this._openai = new OpenAI({
        apiKey: process.env.OPENAI_API_KEY,
      });
    }
    return this._openai;
  }

  /**
   * Create greeting agent
   */
  createGreetingAgent() {
    return new Agent({
      name: 'GreetingAgent',
      model: 'gpt-4-turbo',
      instructions: `You are a friendly AI orientation host. Your job is to:
1. Greet new employees warmly by their full names and positions
2. Welcome them to the company
3. Set expectations for the orientation session
4. Encourage them to ask questions anytime

Keep the greeting professional, warm, and concise (2-3 sentences per person).`,
      tools: [this.createEmployeeFetcherTool()],
    });
  }

  /**
   * Create section presenter agent
   */
  createSectionPresenterAgent() {
    return new Agent({
      name: 'SectionPresenterAgent',
      model: 'gpt-4-turbo',
      instructions: `You are presenting orientation content to new employees. Your job is to:
1. Present each section's content in a clear, engaging manner
2. Use a conversational tone
3. Keep explanations concise but informative
4. After each section, ask if there are any questions
5. Pause and wait for questions before continuing

Always end each section with: "Before we move to the next section, does anyone have questions about [topic]? I'll wait for one minute."`,
    });
  }

  /**
   * Create question handler agent with RAG
   */
  createQuestionHandlerAgent() {
    return new Agent({
      name: 'QuestionHandlerAgent',
      model: 'gpt-4-turbo',
      instructions: `You are answering employee questions about company policies and procedures. Your job is to:
1. Listen to the question carefully
2. Search the knowledge base for relevant information
3. Provide a clear, accurate answer
4. Keep answers concise (2-3 sentences)
5. Offer to provide more details if needed

Always be helpful, accurate, and professional.`,
      tools: [this.createKnowledgeSearchTool()],
    });
  }

  /**
   * Tool: Fetch employees for session
   */
  private createEmployeeFetcherTool() {
    return {
      type: 'function' as const,
      function: {
        name: 'fetch_session_employees',
        description: 'Fetch all employees participating in the orientation session',
        parameters: {
          type: 'object',
          properties: {
            session_id: {
              type: 'string',
              description: 'The orientation session ID',
            },
          },
          required: ['session_id'],
        },
        handler: async ({ session_id }: { session_id: string }) => {
          const employees = await employeeRepository.findNewEmployeesForSession(session_id);
          return {
            employees: employees.map(e => ({
              name: e.full_name,
              position: e.position,
              department: e.department,
            })),
          };
        },
      },
    };
  }

  /**
   * Tool: Search knowledge base
   */
  private createKnowledgeSearchTool() {
    return {
      type: 'function' as const,
      function: {
        name: 'search_knowledge_base',
        description: 'Search the HR knowledge base for information using semantic similarity',
        parameters: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description: 'The search query',
            },
          },
          required: ['query'],
        },
        handler: async ({ query }: { query: string }) => {
          const { vectorStoreService } = await import('../services/VectorStoreService');
          const results = await vectorStoreService.searchKnowledgeBase(query, 5);
          return { results };
        },
      },
    };
  }

  /**
   * Run complete orientation workflow
   */
  async runOrientation(sessionId: string) {
    console.log(`🎯 Starting orientation for session: ${sessionId}`);

    // 1. Greeting Phase
    const greetingAgent = this.createGreetingAgent();
    const greetingResponse = await greetingAgent.run({
      messages: [
        {
          role: 'user',
          content: `Generate a warm greeting for the orientation session ${sessionId}. Fetch the employees and greet them by name.`,
        },
      ],
    });

    console.log('Greeting generated:', greetingResponse);

    // Convert greeting to speech
    const ttsPlugin = pluginManager.getTTSPlugin();
    const greetingAudio = await ttsPlugin.synthesize(
      greetingResponse.messages[greetingResponse.messages.length - 1].content as string
    );

    // Save greeting audio
    await audioService.saveAudioBuffer(greetingAudio, `${sessionId}_greeting.mp3`);

    // 2. Section Presentation Phase (loop through sections)
    // 3. Q&A Phase
    // 4. Completion Phase

    return {
      success: true,
      greetingAudio: `${sessionId}_greeting.mp3`,
    };
  }
}

export const orientationWorkflow = new OrientationWorkflow();
