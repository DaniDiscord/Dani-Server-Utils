import { AutoSlowModel } from "models/AutoSlow";
import type { AutoSlowSettings } from "types/mongodb";

const WINDOW_SECONDS = 120;
const CHECK_INTERVAL_SECONDS = 15;

interface SlowModeChannel {
  readonly rateLimitPerUser: number;
  setRateLimitPerUser(seconds: number, reason: string): void;
}

export class AutoSlowUtility {
  minSlow: number = 0;
  maxSlow: number = 0;
  minMsgsPerSec: number = 0;
  maxMsgsPerSec: number = 0;
  enabled: boolean = false;

  private readonly messagesBySecond = new Map<number, number>();
  lastMeasuredRate: number = 0;
  lastSlowSet: number | null = null;

  private static _cache: Map<string, AutoSlowUtility> = new Map();

  public static get cache(): Map<string, AutoSlowUtility> {
    return AutoSlowUtility._cache;
  }

  addToCache(channelId: string): void {
    AutoSlowUtility._cache.set(channelId, this);
  }

  removeFromCache(channelId: string): void {
    AutoSlowUtility._cache.delete(channelId);
  }

  static add(channelId: string, instance: AutoSlowUtility): void {
    instance.addToCache(channelId);
  }

  static remove(channelId: string): void {
    const instance = AutoSlowUtility._cache.get(channelId);
    if (instance) {
      instance.removeFromCache(channelId);
    }
  }

  static get(channelId: string): AutoSlowUtility | null {
    return AutoSlowUtility._cache.get(channelId) ?? null;
  }

  setAutoSlowParams(settings: AutoSlowSettings): void {
    this.minSlow = settings.min;
    this.maxSlow = settings.max;
    this.minMsgsPerSec = settings.targetMsgsPerSec;
    this.maxMsgsPerSec = settings.maxMsgsPerSec;
    this.enabled = settings.enabled;
    if (!this.enabled) this.messagesBySecond.clear();
  }

  messageSent(): void {
    if (!this.enabled) return;
    const second = Math.floor(Date.now() / 1000);
    const count = this.messagesBySecond.get(second) ?? 0;
    this.messagesBySecond.set(second, count + 1);
  }

  private measureRate(now: number): number {
    const end = Math.floor(now);
    let messages = 0;
    for (const [second, count] of this.messagesBySecond) {
      if (second < end - WINDOW_SECONDS) this.messagesBySecond.delete(second);
      else if (second < end) messages += count;
    }
    return messages / WINDOW_SECONDS;
  }

  private getOptimalSlowMode(rate: number): number {
    if (rate <= this.minMsgsPerSec) return this.minSlow;
    if (rate >= this.maxMsgsPerSec) return this.maxSlow;

    const fraction =
      (rate - this.minMsgsPerSec) / (this.maxMsgsPerSec - this.minMsgsPerSec);
    return this.minSlow + fraction * (this.maxSlow - this.minSlow);
  }

  setOptimalSlowMode(channel: SlowModeChannel): void {
    if (!this.enabled) return;

    const now = Date.now() / 1000;
    if (this.lastSlowSet !== null && now - this.lastSlowSet < CHECK_INTERVAL_SECONDS)
      return;

    this.lastSlowSet = now;
    this.lastMeasuredRate = this.measureRate(now);

    const newSlow = Math.round(this.getOptimalSlowMode(this.lastMeasuredRate));
    if (newSlow === channel.rateLimitPerUser || !Number.isFinite(newSlow)) return;

    channel.setRateLimitPerUser(newSlow, "Stabilizing Chat Flow");
  }

  /**
   * Get autoslow data.
   * @param channelId the channel the autoslow is in.
   * @returns Promise\<AutoSlowUtility\> | null
   */
  static async getAutoSlow(channelId: string): Promise<AutoSlowUtility | null> {
    const cached = AutoSlowUtility.cache.get(channelId);
    if (cached) return cached;

    const autoSlowConfig = await AutoSlowModel.findOne({ channelId });
    if (!autoSlowConfig) return null;

    const autoSlow = new AutoSlowUtility();
    autoSlow.setAutoSlowParams(autoSlowConfig);

    AutoSlowUtility.cache.set(channelId, autoSlow);
    return autoSlow;
  }
}
