import { expect, type Locator } from '@playwright/test';

type RGB = [red: number, green: number, blue: number];

export async function measureControlContrast(control: Locator): Promise<{ fill: number; border: number }> {
  await expect(control).toBeVisible();
  await expect(control).toBeEnabled();

  const colors = await control.evaluate((element) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Cannot measure control colors without a canvas context.');

    const controlStyle = getComputedStyle(element);
    if (controlStyle.backgroundImage !== 'none') {
      throw new Error('Control contrast measurement requires a solid fill.');
    }
    const backgrounds: string[] = [];
    for (let node = element.parentElement; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.backgroundImage !== 'none') {
        throw new Error('Control contrast measurement requires a solid background.');
      }
      backgrounds.push(style.backgroundColor);
    }

    for (const color of ['white', ...backgrounds.reverse()]) {
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
    }
    const hasBorder = !['none', 'hidden'].includes(controlStyle.borderTopStyle) && parseFloat(controlStyle.borderTopWidth) > 0;
    const samples: RGB[] = [];
    for (const color of [undefined, controlStyle.backgroundColor, controlStyle.borderTopColor]) {
      if (color !== undefined) {
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
      }
      const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
      samples.push([red, green, blue]);
    }
    const [background, fill, border] = samples;
    return { background, fill, border: hasBorder ? border : background };
  });

  return {
    fill: contrastRatio(colors.fill, colors.background),
    border: contrastRatio(colors.border, colors.background)
  };
}

function contrastRatio(color: RGB, background: RGB): number {
  const a = relativeLuminance(color);
  const b = relativeLuminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function relativeLuminance(color: RGB): number {
  const [red, green, blue] = color.map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}
