/**
 * Simple Orientation Agent using OpenAI Agents SDK
 *
 * This agent:
 * 1. Reads orientation sections from database
 * 2. Speaks them using OpenAI TTS
 * 3. Answers questions using RAG (vector search on HR knowledge)
 */

import { Agent, run } from '@openai/agents';
import OpenAI from 'openai';
import { sectionRepository } from '../../data/repositories/SectionRepository';
import { vectorStoreService } from '../services/VectorStoreService';
import * as fs from 'fs/promises';
import * as path from 'path';

export class OrientationAgent {
  private openai: OpenAI;

  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }

  /**
   * Create the main orientation host agent
   * This agent presents sections and answers questions
   */
  createHostAgent() {
    return new Agent({
      name: 'OrientationHost',
      instructions: `You are a friendly AI orientation host for new employees. Your job is to:
1. Present orientation content in a clear, conversational tone
2. Answer employee questions about company policies using the knowledge base
3. Keep explanations concise and engaging
4. Always be professional and welcoming

When presenting a section, read the content naturally as if you're talking to the employees.
When answering questions, use the search_knowledge_base tool to find accurate information.`,
    });
  }

  /**
   * Tool: Search HR knowledge base using vector similarity
   */
  async searchKnowledgeBase(query: string): Promise<string> {
    try {
      const results = await vectorStoreService.searchKnowledgeBase(query, 3);

      if (results.length === 0) {
        return 'No relevant information found in the knowledge base.';
      }

      // Format results for the agent
      const context = results
        .map((doc: any, i: number) =>
          `[${i + 1}] ${doc.title}\n${doc.content}\n(Similarity: ${(doc.similarity * 100).toFixed(0)}%)`
        )
        .join('\n\n');

      return context;
    } catch (error) {
      console.error('Knowledge search error:', error);
      return 'Error searching knowledge base.';
    }
  }

  /**
   * Generate speech from text using OpenAI TTS
   */
  async generateSpeech(text: string, filename: string): Promise<string> {
    try {
      const mp3 = await this.openai.audio.speech.create({
        model: 'tts-1-hd',
        voice: 'alloy',
        input: text,
        speed: 1.0,
      });

      const buffer = Buffer.from(await mp3.arrayBuffer());
      const outputPath = path.join(process.cwd(), 'output', filename);

      // Ensure output directory exists
      await fs.mkdir(path.join(process.cwd(), 'output'), { recursive: true });

      await fs.writeFile(outputPath, buffer);

      return `/audio/${filename}`;
    } catch (error) {
      console.error('TTS error:', error);
      throw error;
    }
  }

  /**
   * Present a section - generates speech for section content
   */
  async presentSection(sectionNumber: number): Promise<{ text: string; audioUrl: string }> {
    try {
      // Fetch section from database
      const section = await sectionRepository.findByNumber(sectionNumber);

      if (!section) {
        throw new Error(`Section ${sectionNumber} not found`);
      }

      // Create agent
      const agent = this.createHostAgent();

      // Ask agent to present the section
      const prompt = `Present this orientation section to new employees.
Be conversational and engaging. Here is the content:

Title: ${section.section_title}
Content: ${section.content}

Present it in a warm, professional manner as if you're speaking directly to the employees.`;

      const result = await run(agent, prompt);
      const presentationText = result.finalOutput as string;

      // Generate speech audio
      const audioFilename = `section_${sectionNumber}_${Date.now()}.mp3`;
      const audioUrl = await this.generateSpeech(presentationText, audioFilename);

      return {
        text: presentationText,
        audioUrl,
      };
    } catch (error) {
      console.error(`Error presenting section ${sectionNumber}:`, error);
      throw error;
    }
  }

  /**
   * Generate welcome message for new employees
   */
  async generateWelcome(): Promise<{ text: string; audioUrl: string }> {
    try {
      const welcomeText = `Welcome to our company! I'm your AI orientation assistant, and I'm here to guide you through your onboarding journey.

I'll be introducing you to our company culture, policies, and procedures. After each section, I'll pause to see if you have any questions.

You can activate me anytime by saying "Hello Assistant" and then ask your question. I'll search our knowledge base and provide you with accurate information.

Let's begin with an introduction to our company and its values.`;

      const audioFilename = `welcome_${Date.now()}.mp3`;
      const audioUrl = await this.generateSpeech(welcomeText, audioFilename);

      return {
        text: welcomeText,
        audioUrl,
      };
    } catch (error) {
      console.error('Error generating welcome:', error);
      throw error;
    }
  }

  /**
   * Answer a question using RAG
   */
  async answerQuestion(question: string): Promise<{ answer: string; audioUrl: string; sources: string[] }> {
    console.log('🔍 ============ answerQuestion START ============');
    console.log('🔍 Question:', question);

    try {
      // Search knowledge base
      console.log('🔍 Searching knowledge base...');
      const results = await vectorStoreService.searchKnowledgeBase(question, 3);
      console.log('🔍 Search results count:', (results as any[]).length);
      console.log('🔍 Search results:', JSON.stringify(results, null, 2).substring(0, 500));

      if ((results as any[]).length === 0) {
        console.log('🔍 No results found - using fallback answer');
        const fallbackAnswer = "I don't have specific information about that in our knowledge base yet. Please check with HR directly or visit the HR portal.";
        const audioFilename = `answer_${Date.now()}.mp3`;
        const audioUrl = await this.generateSpeech(fallbackAnswer, audioFilename);

        return {
          answer: fallbackAnswer,
          audioUrl,
          sources: [],
        };
      }

      // Extract unique source files
      const sources = [...new Set((results as any[]).map((doc: any) => doc.title || doc.metadata?.sourceFile || 'HR Knowledge Base').filter(Boolean))];
      console.log('🔍 Sources extracted:', sources);

      // Format context with source information
      const context = (results as any[])
        .map((doc: any, i: number) => {
          const sourceFile = doc.title || doc.metadata?.sourceFile || 'Unknown';
          return `[Source: ${sourceFile}]\n${doc.content}`;
        })
        .join('\n\n---\n\n');

      console.log('🔍 Context for agent:', context.substring(0, 300) + '...');

      // Create agent
      const agent = this.createHostAgent();

      // Ask agent to answer the question using the context
      const prompt = `An employee asked: "${question}"

Here is relevant information from our HR knowledge base:

${context}

Please provide a clear, helpful answer based on this information. Keep it concise (2-3 sentences).
Mention the source document name in your answer naturally (e.g., "According to the Leave Policy...").
If the knowledge base doesn't have the answer, say so politely and suggest they check with HR.`;

      console.log('🔍 Calling OpenAI agent...');
      const result = await run(agent, prompt);
      const answer = result.finalOutput as string;
      console.log('🔍 Agent answer:', answer);

      // Generate speech audio
      console.log('🔍 Generating speech audio...');
      const audioFilename = `answer_${Date.now()}.mp3`;
      const audioUrl = await this.generateSpeech(answer, audioFilename);
      console.log('🔍 Audio URL:', audioUrl);

      console.log(`✅ Answered question using ${sources.length} source(s):`, sources);
      console.log('🔍 ============ answerQuestion END ============');

      return {
        answer,
        audioUrl,
        sources,
      };
    } catch (error) {
      console.error('🔍 Error answering question:', error);
      throw error;
    }
  }


  /**
   * Complete orientation workflow
   * Returns all sections with audio URLs
   */
  async getOrientationSections(): Promise<Array<{
    number: number;
    title: string;
    text: string;
    audioUrl: string
  }>> {
    try {
      const sections = await sectionRepository.findAll();
      const results = [];

      for (const section of sections) {
        const { text, audioUrl } = await this.presentSection(section.section_number);
        results.push({
          number: section.section_number,
          title: section.section_title,
          text,
          audioUrl,
        });
      }

      return results;
    } catch (error) {
      console.error('Error getting orientation sections:', error);
      throw error;
    }
  }
}

// Export singleton
export const orientationAgent = new OrientationAgent();
