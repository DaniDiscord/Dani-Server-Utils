import {
  ApplicationCommandOptionType,
  ApplicationCommandType,
  ChatInputCommandInteraction,
  MessageFlags,
  PermissionsBitField,
} from "discord.js";

import {
  AutoSlowModel,
  DEFAULT_MAX_FREQUENCY,
  DEFAULT_MIN_FREQUENCY,
} from "models/AutoSlow";
import { AutoSlowUtility } from "../../utilities/autoSlow";
import { CustomApplicationCommand } from "lib/core/command";
import DefaultClientUtilities from "lib/util/defaultUtilities";
import { DsuClient } from "lib/core/DsuClient";
import { PermissionLevels } from "types/commands";

const MIN = "min";
const MAX = "max";
const MIN_FREQUENCY = "minfrequency";
const MAX_FREQUENCY = "maxfrequency";
const ENABLED = "enabled";

const CONFIG = "config";
const GET = "get";
const REMOVE = "remove";

export default class AutoSlow extends CustomApplicationCommand {
  constructor(client: DsuClient) {
    super("autoslow", client, {
      type: ApplicationCommandType.ChatInput,
      description: "Automatic Slow mode",
      permissionLevel: PermissionLevels.USER,
      applicationData: [
        {
          name: CONFIG,
          description: "Configure autoslow",
          type: ApplicationCommandOptionType.Subcommand,
          level: PermissionLevels.MODERATOR,
          options: [
            {
              name: MIN,
              description: "Minimum value for slow mode (1 second at least)",
              type: ApplicationCommandOptionType.Integer,
              min_value: 1,
              max_value: 21600,
            },
            {
              name: MAX,
              description: "Maximum slowmode in seconds (suggested: 300)",
              type: ApplicationCommandOptionType.Integer,
              min_value: 1,
              max_value: 21600,
            },
            {
              name: MIN_FREQUENCY,
              description: `Messages/sec at or below which minimum slowmode applies (default: ${DEFAULT_MIN_FREQUENCY})`,
              type: ApplicationCommandOptionType.Number,
              min_value: 0,
            },
            {
              name: MAX_FREQUENCY,
              description: `Messages/sec at or above which maximum slowmode applies (default: ${DEFAULT_MAX_FREQUENCY})`,
              type: ApplicationCommandOptionType.Number,
              min_value: 0,
            },
            {
              name: ENABLED,
              description: "Autoslow enabled/disabled",
              type: ApplicationCommandOptionType.Boolean,
            },
          ],
        },
        {
          name: REMOVE,
          level: PermissionLevels.MODERATOR,

          description:
            "Removes autoslow from the channel entirely (Prefer disabling instead)",
          type: ApplicationCommandOptionType.Subcommand,
        },
        {
          name: GET,
          level: PermissionLevels.HELPER,
          description: "Gets autoslow parameters for channel",
          type: ApplicationCommandOptionType.Subcommand,
        },
      ],
      defaultMemberPermissions: new PermissionsBitField("Administrator"),
    });
  }
  getParamsForEmbed(autoSlow: AutoSlowUtility) {
    return [
      {
        name: "Minimum slowmode",
        value: `${autoSlow.minSlow}s at or below ${autoSlow.minMsgsPerSec} msg/s`,
      },
      {
        name: "Maximum slowmode",
        value: `${autoSlow.maxSlow}s at or above ${autoSlow.maxMsgsPerSec} msg/s`,
      },
      { name: "State", value: autoSlow.enabled ? "enabled" : "disabled" },
    ];
  }

  async run(interaction: ChatInputCommandInteraction) {
    const subCommand = interaction.options.getSubcommand();
    if (subCommand === REMOVE) {
      await this.removeAutoSlow(interaction.channelId);
      return interaction.reply({
        content: "Autoslow removed successfully",
        flags: MessageFlags.Ephemeral,
      });
    }

    const currentAutoSlow = await AutoSlowUtility.getAutoSlow(interaction.channelId);

    if (subCommand === GET) {
      if (!currentAutoSlow) {
        return interaction.reply({
          embeds: [
            DefaultClientUtilities.generateEmbed("error", {
              title: "Autoslow does not exist in this channel.",
            }),
          ],
        });
      }
      const params = this.getParamsForEmbed(currentAutoSlow);
      const embed = DefaultClientUtilities.generateEmbed("general", {
        title: "Autoslow Parameters",
      }).addFields(params);
      return interaction.reply({
        embeds: [embed],
        flags: MessageFlags.Ephemeral,
      });
    }

    const min = interaction.options.getInteger(MIN) ?? currentAutoSlow?.minSlow;
    const max = interaction.options.getInteger(MAX) ?? currentAutoSlow?.maxSlow;
    const minFrequency =
      interaction.options.getNumber(MIN_FREQUENCY) ??
      currentAutoSlow?.minMsgsPerSec ??
      DEFAULT_MIN_FREQUENCY;
    const maxFrequency =
      interaction.options.getNumber(MAX_FREQUENCY) ??
      currentAutoSlow?.maxMsgsPerSec ??
      DEFAULT_MAX_FREQUENCY;
    const enabled = interaction.options.getBoolean(ENABLED) ?? currentAutoSlow?.enabled;

    if (
      !interaction.channelId ||
      min === undefined ||
      max === undefined ||
      enabled === undefined
    ) {
      await interaction.reply({
        embeds: [
          DefaultClientUtilities.generateEmbed("error", {
            title: "Missing parameters",
            description: "Set min, max and enabled when configuring a new channel.",
          }),
        ],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (min > max || minFrequency >= maxFrequency) {
      await interaction.reply({
        embeds: [
          DefaultClientUtilities.generateEmbed("error", {
            title: "Invalid autoslow range",
            description:
              "Min cannot exceed max, and minfrequency must be below maxfrequency.",
          }),
        ],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const settings = {
      min,
      max,
      targetMsgsPerSec: minFrequency,
      maxMsgsPerSec: maxFrequency,
      enabled,
    };
    await AutoSlowModel.findOneAndUpdate({ channelId: interaction.channelId }, settings, {
      upsert: true,
    });
    const autoSlow = currentAutoSlow ?? new AutoSlowUtility();
    autoSlow.setAutoSlowParams(settings);
    AutoSlowUtility.add(interaction.channelId, autoSlow);
    const params = this.getParamsForEmbed(autoSlow);

    return interaction.reply({
      embeds: [
        DefaultClientUtilities.generateEmbed("success", {
          title: "Slow Mode Setup Successful",
          fields: params,
        }),
      ],
      flags: MessageFlags.Ephemeral,
    });
  }

  /**
   * Remove autoslow data from given channel and DB.
   * @param channelId the channel the autoslow is in.
   * @returns Promise\<void\>
   */
  private async removeAutoSlow(channelId: string): Promise<void> {
    AutoSlowUtility.cache.delete(channelId);
    await AutoSlowModel.deleteOne({ channelId: channelId });
  }
}
