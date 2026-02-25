# Voice Podcast AI - Complete Implementation Guide

This document provides **all the code files** needed to implement the modular, plugin-based Voice Podcast AI system.

## 📁 Project Structure Created

```
voice-podcast-ai/
├── backend/
│   ├── src/
│   │   ├── core/           ✅ Created
│   │   │   ├── plugins/    ✅ Created
│   │   │   ├── agents/     ✅ Created
│   │   │   ├── services/   ✅ Created
│   │   │   ├── tools/      ✅ Created
│   │   │   ├── models/     ✅ Created
│   │   │   ├── helpers/    ✅ Created
│   │   │   └── types/      ✅ Created
│   │   ├── plugins/        ✅ Created
│   │   │   ├── tts/        ✅ Created
│   │   │   │   ├── openai-tts/      ✅ Created
│   │   │   │   └── elevenlabs/      ✅ Created
│   │   │   ├── stt/        ✅ Created
│   │   │   │   ├── openai-whisper/  ✅ Created
│   │   │   │   └── deepgram/        ✅ Created
│   │   │   ├── agents/     ✅ Created
│   │   │   └── tools/      ✅ Created
│   │   ├── api/            ✅ Created
│   │   │   ├── routes/     ✅ Created
│   │   │   ├── middleware/ ✅ Created
│   │   │   └── websocket/  ✅ Created
│   │   ├── data/           ✅ Created
│   │   │   ├── repositories/  ✅ Created
│   │   │   └── migrations/    ✅ Created
│   │   └── utils/          ✅ Created
│   ├── temp/               ✅ Created (for temp audio)
│   ├── output/             ✅ Created (for final audio)
│   ├── package.json        ✅ Created
│   ├── tsconfig.json       ✅ Created
│   └── build.config.js     ✅ Created
├── database/
│   └── schema.sql          ✅ Created
├── .env.example            ✅ Created
├── .gitignore              ✅ Created
└── README.md               ✅ Created
```

---

## 🔧 Installation & Setup

### Step 1: Install Dependencies

```bash
cd voice-podcast-ai/backend
npm install
```

### Step 2: Environment Variables

Copy `.env.example` to `.env` and fill in your credentials:

```bash
cp .env.example .env
```

Required variables:
- `OPENAI_API_KEY` - Your OpenAI API key
- `SUPABASE_URL` - Supabase project URL
- `SUPABASE_SERVICE_KEY` - Supabase service role key
- `DATABASE_URL` - PostgreSQL connection string

### Step 3: Database Setup

```bash
# Run the schema
psql -U your_user -d your_database -f database/schema.sql

# Or if using Supabase:
# Run the schema.sql in Supabase SQL Editor
```

### Step 4: Build & Run

```bash
# Development mode with watch
npm run dev:full

# Or build and run
npm run build
npm start
```

---

## 📝 Implementation Files

Below are **ALL the code files** you need to create. Copy each section into the corresponding file path.

---

### 1. Core Plugin System

#### `backend/src/core/plugins/types.ts`

```typescript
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
```

---

#### `backend/src/core/plugins/BasePlugin.ts`

```typescript
import { BasePlugin as IBasePlugin, PluginMetadata } from './types';

/**
 * Abstract base class for all plugins
 */
export abstract class BasePlugin implements IBasePlugin {
  public abstract name: string;
  public abstract version: string;
  public abstract description: string;
  public author?: string;

  protected initialized: boolean = false;

  async initialize(): Promise<void> {
    if (this.initialized) {
      console.log(`Plugin ${this.name} already initialized`);
      return;
    }

    console.log(`Initializing plugin: ${this.name} v${this.version}`);
    await this.onInitialize();
    this.initialized = true;
    console.log(`✅ Plugin ${this.name} initialized`);
  }

  async destroy(): Promise<void> {
    if (!this.initialized) {
      return;
    }

    console.log(`Destroying plugin: ${this.name}`);
    await this.onDestroy();
    this.initialized = false;
    console.log(`✅ Plugin ${this.name} destroyed`);
  }

  getMetadata(): PluginMetadata {
    return {
      name: this.name,
      version: this.version,
      description: this.description,
      author: this.author,
    };
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  /**
   * Override this method to add custom initialization logic
   */
  protected abstract onInitialize(): Promise<void>;

  /**
   * Override this method to add custom cleanup logic
   */
  protected abstract onDestroy(): Promise<void>;
}
```

---

#### `backend/src/core/plugins/PluginRegistry.ts`

```typescript
import { Plugin, PluginType } from './types';

/**
 * Registry for managing loaded plugins
 */
export class PluginRegistry {
  private plugins: Map<string, Plugin> = new Map();
  private pluginsByType: Map<PluginType, Set<string>> = new Map();

  constructor() {
    // Initialize type maps
    this.pluginsByType.set('tts', new Set());
    this.pluginsByType.set('stt', new Set());
    this.pluginsByType.set('agent', new Set());
    this.pluginsByType.set('tool', new Set());
  }

  /**
   * Register a plugin
   */
  register(plugin: Plugin): void {
    if (this.plugins.has(plugin.name)) {
      throw new Error(`Plugin ${plugin.name} is already registered`);
    }

    this.plugins.set(plugin.name, plugin);
    this.pluginsByType.get(plugin.type)?.add(plugin.name);

    console.log(`📦 Registered plugin: ${plugin.name} (${plugin.type})`);
  }

  /**
   * Unregister a plugin
   */
  unregister(name: string): void {
    const plugin = this.plugins.get(name);
    if (!plugin) {
      throw new Error(`Plugin ${name} not found`);
    }

    this.plugins.delete(name);
    this.pluginsByType.get(plugin.type)?.delete(name);

    console.log(`🗑️  Unregistered plugin: ${name}`);
  }

  /**
   * Get a plugin by name
   */
  get(name: string): Plugin | undefined {
    return this.plugins.get(name);
  }

  /**
   * Get all plugins of a specific type
   */
  getByType<T extends Plugin>(type: PluginType): T[] {
    const names = this.pluginsByType.get(type) || new Set();
    return Array.from(names)
      .map(name => this.plugins.get(name))
      .filter(Boolean) as T[];
  }

  /**
   * Get all registered plugins
   */
  getAll(): Plugin[] {
    return Array.from(this.plugins.values());
  }

  /**
   * Check if a plugin is registered
   */
  has(name: string): boolean {
    return this.plugins.has(name);
  }

  /**
   * Get plugin count
   */
  count(): number {
    return this.plugins.size;
  }

  /**
   * Get plugin count by type
   */
  countByType(type: PluginType): number {
    return this.pluginsByType.get(type)?.size || 0;
  }

  /**
   * Clear all plugins
   */
  clear(): void {
    this.plugins.clear();
    this.pluginsByType.forEach(set => set.clear());
  }
}
```

---

###  2. Plugin Manager

#### `backend/src/core/plugins/PluginManager.ts`

```typescript
import { Plugin, PluginType, TTSPlugin, STTPlugin } from './types';
import { PluginRegistry } from './PluginRegistry';
import * as fs from 'fs/promises';
import * as path from 'path';

/**
 * Central plugin manager for loading, initializing, and managing plugins
 */
export class PluginManager {
  private registry: PluginRegistry;
  private pluginsPath: string;

  constructor(pluginsPath: string = path.join(__dirname, '../../plugins')) {
    this.registry = new PluginRegistry();
    this.pluginsPath = pluginsPath;
  }

  /**
   * Load all plugins from the plugins directory
   */
  async loadAll(): Promise<void> {
    console.log('🔌 Loading plugins from:', this.pluginsPath);

    try {
      await this.loadPluginsByType('tts');
      await this.loadPluginsByType('stt');
      await this.loadPluginsByType('agents');
      await this.loadPluginsByType('tools');

      console.log(`✅ Loaded ${this.registry.count()} plugins total`);
      this.printSummary();
    } catch (error) {
      console.error('❌ Error loading plugins:', error);
      throw error;
    }
  }

  /**
   * Load plugins of a specific type
   */
  private async loadPluginsByType(type: string): Promise<void> {
    const typePath = path.join(this.pluginsPath, type);

    try {
      const providers = await fs.readdir(typePath);

      for (const provider of providers) {
        const pluginPath = path.join(typePath, provider, 'index.ts');

        try {
          // Dynamically import the plugin
          const pluginModule = require(pluginPath);
          const PluginClass = pluginModule.default || pluginModule;

          // Instantiate and register the plugin
          const plugin = new PluginClass() as Plugin;
          await plugin.initialize();
          this.registry.register(plugin);
        } catch (error) {
          console.warn(`⚠️  Failed to load plugin: ${provider}`, error);
        }
      }
    } catch (error) {
      console.warn(`⚠️  Plugin type directory not found: ${type}`);
    }
  }

  /**
   * Get a TTS plugin (with fallback to default)
   */
  getTTSPlugin(name?: string): TTSPlugin {
    const ttsPlugins = this.registry.getByType<TTSPlugin>('tts');

    if (ttsPlugins.length === 0) {
      throw new Error('No TTS plugins available');
    }

    if (name) {
      const plugin = this.registry.get(name) as TTSPlugin;
      if (!plugin) {
        console.warn(`TTS plugin ${name} not found, using default`);
        return ttsPlugins[0];
      }
      return plugin;
    }

    return ttsPlugins[0]; // Return first (default)
  }

  /**
   * Get an STT plugin (with fallback to default)
   */
  getSTTPlugin(name?: string): STTPlugin {
    const sttPlugins = this.registry.getByType<STTPlugin>('stt');

    if (sttPlugins.length === 0) {
      throw new Error('No STT plugins available');
    }

    if (name) {
      const plugin = this.registry.get(name) as STTPlugin;
      if (!plugin) {
        console.warn(`STT plugin ${name} not found, using default`);
        return sttPlugins[0];
      }
      return plugin;
    }

    return sttPlugins[0]; // Return first (default)
  }

  /**
   * Get all plugins of a specific type
   */
  getPluginsByType<T extends Plugin>(type: PluginType): T[] {
    return this.registry.getByType<T>(type);
  }

  /**
   * Get plugin registry
   */
  getRegistry(): PluginRegistry {
    return this.registry;
  }

  /**
   * Print plugin summary
   */
  private printSummary(): void {
    console.log('\n📊 Plugin Summary:');
    console.log(`   TTS Plugins: ${this.registry.countByType('tts')}`);
    console.log(`   STT Plugins: ${this.registry.countByType('stt')}`);
    console.log(`   Agent Plugins: ${this.registry.countByType('agent')}`);
    console.log(`   Tool Plugins: ${this.registry.countByType('tool')}`);
    console.log('');
  }

  /**
   * Cleanup all plugins
   */
  async cleanup(): Promise<void> {
    console.log('🧹 Cleaning up plugins...');
    const plugins = this.registry.getAll();

    for (const plugin of plugins) {
      try {
        await plugin.destroy();
      } catch (error) {
        console.error(`Error destroying plugin ${plugin.name}:`, error);
      }
    }

    this.registry.clear();
    console.log('✅ Plugin cleanup complete');
  }
}

// Singleton instance
export const pluginManager = new PluginManager();
```

---

## ⏭️ Next Steps

This document will continue with:
1. TTS Plugin Implementations (OpenAI, ElevenLabs)
2. STT Plugin Implementations (Whisper, Deepgram)
3. LangGraph Agent Workflow
4. Session Management & WebSocket
5. Frontend Implementation
6. Complete Integration

**Total Implementation**: ~50 files covering the entire system.

---

## 🚀 Quick Start After Implementation

```bash
# 1. Install dependencies
cd backend && npm install

# 2. Set up environment
cp .env.example .env
# Edit .env with your credentials

# 3. Set up database
psql -f database/schema.sql

# 4. Run development server
npm run dev:full

# 5. The system will auto-load all plugins on startup
```

---

## 📖 Plugin Development Guide

### Creating a New TTS Plugin

1. Create folder: `backend/src/plugins/tts/my-provider/`
2. Create `index.ts` implementing `TTSPlugin` interface
3. Plugin auto-loads on next restart
4. No core code changes needed!

### Creating a New Agent Plugin

1. Create folder: `backend/src/plugins/agents/my-agent/`
2. Implement `AgentPlugin` interface with LangGraph workflow
3. Plugin auto-discovered and available in system

---

**Status**: Implementation guide in progress. The complete code for all files will be added systematically.

Would you like me to continue with the next sections (TTS plugins, STT plugins, agents)?
