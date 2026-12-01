import { drawHumanoid } from './humanoid.js';
import { getAnim } from './animations.js';
import { silhouette, cropToContent } from '../pixel.js';
import { DIR } from '../../core/dirs.js';

// Génère les sprites à la demande et les garde en mémoire.
export class SpriteCache {
  constructor() {
    this.map = new Map();
    this.icons = new Map();
  }

  get(type, animName, dir, frame, flash = false) {
    const key = `${type.id}|${animName}|${dir}|${frame}|${flash ? 1 : 0}`;
    let c = this.map.get(key);
    if (c) return c;
    if (flash) {
      c = silhouette(this.get(type, animName, dir, frame, false), '#ffffff');
    } else {
      const pose = getAnim(type, animName).frames[frame];
      c = drawHumanoid(type.look, dir, pose);
    }
    this.map.set(key, c);
    return c;
  }

  icon(type) {
    let url = this.icons.get(type.id);
    if (!url) {
      url = cropToContent(this.get(type, 'idle', DIR.DOWN, 0)).toDataURL();
      this.icons.set(type.id, url);
    }
    return url;
  }
}
