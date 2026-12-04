import * as THREE from 'three';

export const GLYPH_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789&%@#*§∞ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789&@#';

export const ATLAS_COLS = 10;
export const ATLAS_ROWS = 10;
export const GLYPH_COUNT = ATLAS_COLS * ATLAS_ROWS;

/**
 * Generates a high-resolution procedural glyph atlas on an offscreen canvas.
 * Purely procedural — no external image textures.
 */
export function createGlyphAtlas(maxAnisotropy = 8) {
  const cellSize = 128;
  const width = ATLAS_COLS * cellSize;
  const height = ATLAS_ROWS * cellSize;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';

  for (let i = 0; i < GLYPH_COUNT; i++) {
    const ch = GLYPH_CHARS[i % GLYPH_CHARS.length];
    const col = i % ATLAS_COLS;
    const row = Math.floor(i / ATLAS_COLS);
    const cx = col * cellSize + cellSize * 0.5;
    const cy = row * cellSize + cellSize * 0.52;

    // Alternate slightly between crisp bold monospace and editorial serif
    const isSerif = i % 3 === 0 && /[A-Za-z&§]/.test(ch);
    ctx.font = isSerif
      ? `700 ${Math.floor(cellSize * 0.78)}px Georgia, "Times New Roman", serif`
      : `700 ${Math.floor(cellSize * 0.76)}px "Courier New", Consolas, monospace`;

    // Bold stroke thickens glyphs so dense clusters read as cohesive sculpture
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = 'rgba(255,255,255,0.82)';
    ctx.strokeText(ch, cx, cy);
    ctx.fillText(ch, cx, cy);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;

  return texture;
}
