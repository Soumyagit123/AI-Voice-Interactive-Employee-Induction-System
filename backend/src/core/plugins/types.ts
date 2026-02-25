import { z } from 'zod';

/**
 * Base plugin interface that all plugins must implement
 */
export interface BasePlugin {
  name: string;
  version: string;
  description: string;
  author?: string;
  initialize(): Promise<void>;
  destroy(): Promise<void>;
  getMetadata(): PluginMetadata;
}

export interface PluginMetadata {
  name: string;
  version: string;
  description: string;
  author?: string;
  dependencies?: string[];
  config?: Record<string, any>;
}

export interface PluginConfig {
  enabled: boolean;
  config?: Record<string, any>;
}

/**
 * TTS Plugin Interface
 */
export interface TTSPlugin extends BasePlugin {
  type: 'tts';
  synthesize(text: string, options?: TTSOptions): Promise<Buffer>;
  getVoices(): Promise<Voice[]>;
  estimateCost(text: string): number;
}

export interface TTSOptions {
  voice?: string;
  speed?: number;
  stability?: number;
  similarity_boost?: number;
}

export interface Voice {
  id: string;
  name: string;
  language: string;
  gender?: 'male' | 'female' | 'neutral';
  preview_url?: string;
}

/**
 * STT Plugin Interface
 */
export interface STTPlugin extends BasePlugin {
  type: 'stt';
  transcribe(audioBuffer: Buffer, options?: STTOptions): Promise<string>;
  getSupportedLanguages(): string[];
  estimateCost(durationSeconds: number): number;
}

export interface STTOptions {
  language?: string;
  model?: string;
}

/**
 * Agent Plugin Interface
 */
export interface AgentPlugin extends BasePlugin {
  type: 'agent';
  createAgent(): any; // LangGraph agent
  getTools(): any[];
  getPrompts(): Record<string, string>;
}

/**
 * Tool Plugin Interface
 */
export interface ToolPlugin extends BasePlugin {
  type: 'tool';
  getTool(): any; // LangChain StructuredTool
  getSchema(): z.ZodSchema;
}

export type Plugin = TTSPlugin | STTPlugin | AgentPlugin | ToolPlugin;
export type PluginType = 'tts' | 'stt' | 'agent' | 'tool';
