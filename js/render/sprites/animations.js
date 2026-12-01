// Animations décrites par des "poses" abstraites, indépendantes de la direction.
//  bob      : décalage vertical du haut du corps (+ = vers le bas)
//  lean     : penché avant (+) / arrière (-), de profil
//  swing    : phase du coup d'arme (0 repos → 4 accompagnement), voir grips.js
//  legSwing : écart des pieds (profil) ; liftA/liftB : pied levé
//  armSwing : balancement du bras en marchant
//  smear    : traînée de la lame ; rot : rotation (chute)
//  wave     : ondulation (plumet, étendard)

function walkFrames() {
  const frames = [];
  for (let i = 0; i < 6; i++) {
    const p = (i / 6) * Math.PI * 2, s = Math.sin(p), c = Math.cos(p);
    frames.push({
      d: 0.1,
      bob: Math.abs(s) > 0.6 ? 0 : -1,
      legSwing: Math.round(s * 2.4),
      liftA: c > 0.4 ? 1 : 0,
      liftB: c < -0.4 ? 1 : 0,
      armSwing: Math.round(-s),
      swing: 0.15,
      wave: i % 3 === 0 ? 1 : 0,
    });
  }
  return frames;
}

function build(def) {
  let total = 0;
  def.ends = def.frames.map((f) => (total += f.d));
  def.total = total;
  return def;
}

export const ANIMS = {
  idle: build({
    loop: true,
    frames: [
      { d: 0.45, bob: 0, swing: 0 },
      { d: 0.45, bob: 0, swing: 0.05, wave: 1 },
      { d: 0.45, bob: 1, swing: 0.1, wave: 1 },
      { d: 0.45, bob: 1, swing: 0.05 },
    ],
  }),

  walk: build({ loop: true, frames: walkFrames() }),

  attack: build({
    loop: false,
    hitFrame: 3,
    frames: [
      { d: 0.08, swing: 1, bob: 0 },
      { d: 0.14, swing: 2, bob: -1, lean: -1, wave: 1 },
      { d: 0.05, swing: 2.6, bob: 0, lean: 1, smear: true },
      { d: 0.1, swing: 3, bob: 1, lean: 2, smear: true, legSwing: 1 },
      { d: 0.12, swing: 3.6, bob: 1, lean: 2, legSwing: 1, wave: 1 },
      { d: 0.14, swing: 0.6, bob: 0, lean: 1 },
    ],
  }),

  hurt: build({
    loop: false,
    frames: [
      { d: 0.09, bob: 0, lean: -2, swing: 0.6, wave: 1 },
      { d: 0.14, bob: 0, lean: -1, swing: 0.3 },
    ],
  }),

  death: build({
    loop: false,
    frames: [
      { d: 0.1, lean: -2, swing: 0.6, wave: 1 },
      { d: 0.12, bob: 2, lean: -2, swing: 0.8 },
      { d: 0.1, bob: 3, swing: 1, rot: -35 },
      { d: 0.1, bob: 3, swing: 1, rot: -70 },
      { d: 1, bob: 3, swing: 0.5, rot: -90 },
    ],
  }),
};

export function getAnim(type, name) {
  return (type.anims && type.anims[name]) || ANIMS[name];
}

export function frameAt(anim, t) {
  if (anim.loop) t %= anim.total;
  else if (t >= anim.total) return { index: anim.frames.length - 1, done: true };
  const ends = anim.ends;
  for (let i = 0; i < ends.length; i++) if (t < ends[i]) return { index: i, done: false };
  return { index: ends.length - 1, done: !anim.loop };
}
