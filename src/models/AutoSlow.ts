import { Model, Schema, model } from "mongoose";

import { IAutoSlow } from "../types/mongodb";

export const DEFAULT_MIN_FREQUENCY = 0.25;
export const DEFAULT_MAX_FREQUENCY = 10;

const AutoSlowSchema = new Schema<IAutoSlow>({
  channelId: String,
  min: Number,
  max: Number,
  targetMsgsPerSec: { type: Number, default: DEFAULT_MIN_FREQUENCY },
  maxMsgsPerSec: {
    type: Number,
    default(this: IAutoSlow | null) {
      return this && this.targetMsgsPerSec >= DEFAULT_MAX_FREQUENCY
        ? this.targetMsgsPerSec + DEFAULT_MAX_FREQUENCY
        : DEFAULT_MAX_FREQUENCY;
    },
  },
  enabled: Boolean,
});

export const AutoSlowModel: Model<IAutoSlow> = model("AutoSlow", AutoSlowSchema);
