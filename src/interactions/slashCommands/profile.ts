import {
  ApplicationCommandType,
  ChatInputCommandInteraction,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ActionRowBuilder,
  ComponentType,
  MessageComponentInteraction,
} from "discord.js";
import { CustomApplicationCommand } from "lib/core/command";
import { DsuClient } from "lib/core/DsuClient";
import { PermissionLevels } from "types/commands";
import { XpModel } from "models/Xp";
import { Times } from "types/index";
import XpManager from "lib/core/XpManager";

const natureLevel = 30;

export default class ProfileCommand extends CustomApplicationCommand {
  constructor(client: DsuClient) {
    super("profile", client, {
      type: ApplicationCommandType.ChatInput,
      defaultMemberPermissions: "Administrator",
      permissionLevel: PermissionLevels.USER,
      description: "Customize your xp card",
    });
  }

  async run(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply({ flags: "Ephemeral" });
    const xpModel = await XpModel.findOne({
      guildId: interaction.guildId,
      userId: interaction.user.id,
    });

    if (!xpModel) return interaction.editReply("You haven't earned any XP yet.");
    const xpManager = new XpManager(xpModel.expAmount);
    const menuOptions = [
      new StringSelectMenuOptionBuilder().setLabel("Default").setValue("default"),
    ];

    if (xpManager.level >= natureLevel) {
      menuOptions.push(
        new StringSelectMenuOptionBuilder().setLabel("Nature").setValue("nature"),
      );
    }

    const selectMenu = new StringSelectMenuBuilder()
      .setCustomId("profile_design")
      .setPlaceholder("Choose your XP card design")
      .addOptions(menuOptions);

    const message = await interaction.editReply({
      content: "Choose your XP card design:",
      components: [
        new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(selectMenu),
      ],
    });

    const collector = message.createMessageComponentCollector({
      componentType: ComponentType.StringSelect,
      time: Times.MINUTE * 2,
      filter: (i) => i.user.id === interaction.user.id,
    });

    collector.on("collect", async (component: MessageComponentInteraction) => {
      if (!component.isStringSelectMenu()) return;

      const selectedDesign = component.values[0];
      if (selectedDesign === "nature" && xpManager.level < natureLevel) {
        await component.reply({
          content: "You need level 30",
          flags: "Ephemeral",
        });
        return;
      }

      xpModel.cardDesign = selectedDesign;
      await xpModel.save();

      await component.reply({
        content: `You selected: ${selectedDesign}`,
        flags: "Ephemeral",
      });

      collector.stop();
    });
  }
}
