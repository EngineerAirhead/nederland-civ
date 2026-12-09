// Bake the low-zoom overlay from the same artwork used for individual districts.
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("playwright-core");

async function main(url) {
  if (!url) throw new Error("Pass the URL of the running atlas");
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage();
    await page.goto(url);
    const webp = await page.evaluate(async () => {
      const [grid, density] = await Promise.all([
        load("data/district-grid.json"), json("data/city-board/density.json")
      ]);
      const metresPerPixel = 250;
      const image = document.createElement("canvas");
      image.width = (bounds[2] - bounds[0]) / metresPerPixel;
      image.height = (bounds[3] - bounds[1]) / metresPerPixel;
      const pen = image.getContext("2d");
      const size = hexRadius * 2.1 / metresPerPixel;
      for (const { col, first, ids } of grid.columns) {
        for (let i = 0; i < ids.length; i++) {
          const id = Number(ids[i]);
          if (id === 9) continue;
          const row = first + i, cell = col + "," + row;
          const variant = districtVariant(col, row);
          const sprite = districtSprite(id, variant, grid.terrain[cell], cell, grid, density);
          const [x, y] = hexCenter(col, row);
          pen.drawImage(sprite, (x - bounds[0]) / metresPerPixel - size / 2,
            (bounds[3] - y) / metresPerPixel - size / 2, size, size);
        }
      }
      return image.toDataURL("image/webp", 0.92).split(",")[1];
    });
    await fs.writeFile(path.join(__dirname, "../data/topo/district-texture.webp"), Buffer.from(webp, "base64"));
  } finally {
    await browser.close();
  }
}
main(process.argv[2]).catch(error => { console.error(error); process.exitCode = 1; });
