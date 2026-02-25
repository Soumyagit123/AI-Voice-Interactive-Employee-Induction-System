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
