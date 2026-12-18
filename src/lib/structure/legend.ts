/** A legend drawn below a downloaded structure image: a title line, then a colored dot and a label for each item. */
export interface ImageLegend {
  title: string;
  items: Array<{ color: string; label: string }>;
}

const loadImage = (url: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The image could not be read'));
    image.src = url;
  });

/**
 * The image with the legend below it, on the same transparent background, as a PNG data URL. The text is black, for print,
 * and its size follows the width of the image; the items wrap onto more lines when they do not fit.
 */
export async function addLegend(imageUrl: string, legend: ImageLegend): Promise<string> {
  const image = await loadImage(imageUrl);
  const width = image.width;
  const font = width / 55;
  const gap = font * 0.8;
  const dot = font * 0.75;
  const family = getComputedStyle(document.body).fontFamily || 'sans-serif';
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('The legend could not be drawn');

  // Place the items in lines first, to know the height of the legend.
  context.font = `${font}px ${family}`;
  const lines: Array<Array<{ color: string; label: string; x: number }>> = [[]];
  let x = gap;
  for (const item of legend.items) {
    const itemWidth = dot + font * 0.4 + context.measureText(item.label).width;
    if (x > gap && x + itemWidth > width - gap) {
      lines.push([]);
      x = gap;
    }
    lines[lines.length - 1].push({ ...item, x });
    x += itemWidth + font * 1.5;
  }
  const lineHeight = font * 1.5;
  const legendHeight = gap + lineHeight * (1 + lines.length) + gap;

  canvas.width = width;
  canvas.height = image.height + legendHeight;
  context.drawImage(image, 0, 0);
  context.fillStyle = '#000000';
  context.textBaseline = 'middle';
  let y = image.height + gap + lineHeight / 2;
  context.font = `600 ${font}px ${family}`;
  context.fillText(legend.title, gap, y);
  context.font = `${font}px ${family}`;
  for (const line of lines) {
    y += lineHeight;
    for (const item of line) {
      context.beginPath();
      context.arc(item.x + dot / 2, y, dot / 2, 0, 2 * Math.PI);
      context.fillStyle = item.color;
      context.fill();
      context.lineWidth = Math.max(1, font / 20);
      context.strokeStyle = '#000000';
      context.stroke();
      context.fillStyle = '#000000';
      context.fillText(item.label, item.x + dot + font * 0.4, y);
    }
  }
  return canvas.toDataURL('image/png');
}
