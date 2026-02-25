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
