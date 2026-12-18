import { CanvasRenderingContext2D, createCanvas, loadImage, registerFont } from "canvas";

import { parse } from "twemoji-parser";

registerFont("Fonts/DarumaDropOne-Regular.ttf", {
  family: "DarumaDropOne",
});

export interface IGenerateXpCardProps {
  username: string;
  avatarURL: string;
  level: number;
  xp: number;
  xpNeeded: number;
  rank: number;
  cardDesign: string;
}

const levelGradients: { minLevel: number; left: string; right: string }[] = [
  { minLevel: 50, left: "#7c9df8", right: "#1858fe" },
  { minLevel: 45, left: "#85f4fe", right: "#0feafe" },
  { minLevel: 40, left: "#0bfea5", right: "#4fdaa4" },
  { minLevel: 35, left: "#91f071", right: "#55e421" },
  { minLevel: 30, left: "#d3fd3f", right: "#bdfe3d" },
  { minLevel: 25, left: "#f0e87d", right: "#f4ea2b" },
  { minLevel: 20, left: "#f7c126", right: "#fbb81a" },
  { minLevel: 15, left: "#f08b5b", right: "#ff7f19" },
  { minLevel: 10, left: "#fa5a75", right: "#f73f76" },
  { minLevel: 5, left: "#cb6eee", right: "#843efe" },
];

function getGradientForLevel(level: number) {
  for (const { minLevel, left, right } of levelGradients) {
    if (level >= minLevel) {
      return { left, right };
    }
  }
  return { left: "#8f8f8f", right: "#636363" };
}

export async function generateXpCard({
  username,
  avatarURL,
  level,
  xp,
  xpNeeded,
  rank,
  cardDesign,
}: IGenerateXpCardProps) {
  const padding = cardDesign === "nature" ? 20 : 20;
  const width = cardDesign === "nature" ? 1244 : 1240;
  const height = cardDesign === "nature" ? 344 : 340;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  const cornerRadius = 30;

  ctx.fillStyle = "rgba(0, 0, 0, 0)";
  ctx.fillRect(0, 0, width, height);

  ctx.translate(padding, padding);

  if (cardDesign === "nature") {
    ctx.imageSmoothingEnabled = false;
    const natureBackground = await loadImage("img/Nature_card/Nature_Background.png");
    ctx.drawImage(natureBackground, 0, 0);
  } else {
    ctx.fillStyle = "#121317";
    drawRoundedRect(ctx, 0, 0, 1200, 300, cornerRadius);
    ctx.fill();
  }

  ctx.lineWidth = 6;
  const { left, right } = getGradientForLevel(level);
  const borderGradient = ctx.createLinearGradient(0, 0, 1200, 300);
  borderGradient.addColorStop(0, left);
  borderGradient.addColorStop(1, right);

  ctx.strokeStyle = borderGradient;
  drawRoundedRect(
    ctx,
    ctx.lineWidth / 2,
    ctx.lineWidth / 2,
    1200 - ctx.lineWidth,
    300 - ctx.lineWidth,
    cornerRadius,
  );
  ctx.stroke();

  let avatar;
  try {
    avatar = await loadImage(avatarURL);
  } catch (error) {
    avatar = await loadImage("https://cdn.discordapp.com/embed/avatars/0.png");
  }

  const avatarX = cardDesign === "nature" ? 24 : 40;
  const avatarY = cardDesign === "nature" ? 26 : 25;
  const avatarSize = cardDesign === "nature" ? 256 : 250;

  ctx.save();
  if (cardDesign === "nature") {
    drawRoundedRect(ctx, avatarX, avatarY, avatarSize, avatarSize, 8);
  } else {
    ctx.beginPath();
    ctx.arc(
      avatarX + avatarSize / 2,
      avatarY + avatarSize / 2,
      avatarSize / 2,
      0,
      Math.PI * 2,
      true,
    );
    ctx.closePath();
  }

  ctx.clip();
  if (cardDesign === "nature") {
    ctx.imageSmoothingEnabled = false;
  }
  ctx.drawImage(avatar, avatarX, avatarY, avatarSize, avatarSize);
  ctx.restore();

  if (cardDesign === "nature") {
    ctx.imageSmoothingEnabled = false;
    const pfpBorder = await loadImage("img/Nature_card/Nature_PFP_Border.png");
    ctx.drawImage(pfpBorder, 0, 0);
  }

  if (cardDesign !== "nature") {
    ctx.beginPath();
    ctx.arc(
      avatarX + avatarSize / 2,
      avatarY + avatarSize / 2,
      avatarSize / 2 + 3,
      0,
      Math.PI * 2,
      true,
    );
    ctx.strokeStyle = "#2d2e2e";
    ctx.lineWidth = 10;
    ctx.stroke();
  }

  // Username
  const usernameX = 325;
  const nameY = 100;

  await drawTextWithEmojis(ctx, username, usernameX, nameY, 36, "#ffffff", cardDesign);

  // Role Icon
  const nearestRole = Math.floor(level / 5) * 5;
  if (nearestRole >= 5 && nearestRole <= 50) {
    try {
      const roleIcon = await loadImage(
        cardDesign === "nature"
          ? `img/Nature_card/Levels/role_${nearestRole}.png`
          : `img/role_${nearestRole}.png`,
      );
      const iconSize = cardDesign === "nature" ? 90 : 80;
      const iconMargin = 25;

      ctx.drawImage(
        roleIcon,
        ctx.measureText(username).width + iconMargin + usernameX,
        cardDesign === "nature" ? nameY - 90 : 50,
        iconSize,
        iconSize,
      );
    } catch (_) {
      console.warn(`Role icon for level ${nearestRole} not found.`);
    }
  }

  // Level
  ctx.font = cardDesign === "nature" ? "44px DarumaDropOne" : "bold 44px Liberation Sans";

  ctx.fillStyle = cardDesign === "nature" ? "#ffffff" : right;
  ctx.fillText(
    `Level: ${level}`,
    usernameX + 2,
    nameY + (cardDesign === "nature" ? 15 : 55),
  );

  // Rank
  ctx.font = cardDesign === "nature" ? "52px DarumaDropOne" : "bold 52px Liberation Sans";

  ctx.fillStyle = "#c3d4d0";
  const rankText = cardDesign === "nature" ? `#${rank}` : `Rank #${rank}`;
  const textMetrics = ctx.measureText(rankText);
  ctx.fillText(rankText, width - textMetrics.width - 80, 80);

  // XP bar
  const barX = cardDesign === "nature" ? 329 : 325;
  const barY = cardDesign === "nature" ? 147 : 180;
  const barWidth = cardDesign === "nature" ? 601 : 600;
  const barHeight = cardDesign === "nature" ? 66 : 45;
  const progress = Math.max(0.02, Math.min(xp / xpNeeded, 1));

  if (cardDesign === "nature") {
    const barBackground = await loadImage("img/Nature_card/XP_Bar_Background.png");

    const barFilled = await loadImage("img/Nature_card/XP_Bar_Filled.png");

    ctx.drawImage(barBackground, barX, barY, barWidth, barHeight);
    const progressWidth = Math.max(40, barWidth * progress);
    ctx.save();
    ctx.beginPath();
    ctx.rect(barX, barY, progressWidth, barHeight);
    ctx.clip();
    ctx.drawImage(barFilled, barX, barY, barWidth, barHeight);
    ctx.restore();
  } else {
    ctx.fillStyle = "#23272A";
    drawRoundedRect(ctx, barX, barY, barWidth, barHeight, 20);
    ctx.fill();

    const progressWidth = Math.max(40, barWidth * progress);

    ctx.save();

    drawRoundedRect(ctx, barX, barY, progressWidth, barHeight, 20);
    ctx.clip();

    const gradient = ctx.createLinearGradient(barX, 0, barX + barWidth, 0);
    gradient.addColorStop(0, left);
    gradient.addColorStop(1, right);
    ctx.fillStyle = gradient;

    ctx.fillRect(barX, barY, progressWidth, barHeight);

    ctx.restore();

    ctx.strokeStyle = "#ffffff20";
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, barX, barY, barWidth, barHeight, 20);
    ctx.stroke();
  }

  ctx.fillStyle =
    cardDesign === "nature" ? "#ffffff" : progress > 0.3 ? "#000000" : "#ffffff";

  ctx.font = cardDesign === "nature" ? "24px DarumaDropOne" : "bold 24px Arial";

  const xpText = `${xp.toLocaleString()} / ${xpNeeded.toLocaleString()} XP`;
  const metric = ctx.measureText(xpText);
  const textX = progress > 0.4 ? barX + 15 : barX + barWidth - metric.width - 15;
  const textY = barY + barHeight / 2 + 8;

  ctx.fillText(xpText, textX, textY);

  return canvas.toBuffer("image/png");
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export async function drawTextWithEmojis(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fontSize: number = 36,
  color: string = "#ffffff",
  cardDesign: string = "default",
) {
  if (cardDesign === "nature") {
    fontSize = 42;
  }

  ctx.font = `bold ${fontSize}px ${cardDesign === "nature" ? "DarumaDropOne" : "Liberation Sans"}`;
  ctx.textBaseline = "alphabetic";

  if (cardDesign === "nature") {
    y -= 26;
  }

  let cursorX = x;

  const parts = text.split(/(\p{Emoji_Presentation}|\p{Extended_Pictographic})/gu);

  for (const part of parts) {
    if (!part) continue;

    const parsed = parse(part);
    if (parsed.length > 0) {
      // It's an emoji
      const emoji = parsed[0];
      const codepoint = Array.from(emoji.text)
        .map((c) => c.codePointAt(0)!.toString(16))
        .join("-");
      const url = `https://twemoji.maxcdn.com/v/latest/72x72/${codepoint}.png`;

      try {
        const img = await loadImage(url);

        const size = fontSize * 1.1;
        const offsetY = y - fontSize * 0.85;

        ctx.drawImage(img, cursorX, offsetY, size, size);
        cursorX += size;
      } catch (err) {
        console.warn("Failed to load emoji:", part, err);
      }
    } else {
      ctx.fillStyle = color;
      ctx.fillText(part, cursorX, y);
      cursorX += ctx.measureText(part).width;
    }
  }

  return cursorX;
}
