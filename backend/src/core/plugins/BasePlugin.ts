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
