import { showAt } from "./layout-flames.js";
import { group, disposeTree, glowMap } from "./flames/geometry.js";
import { atmosphere, cinders, footlights, plume } from "./flames/effects.js";
import { dragon } from "./flames/dragon.js";
import { keep, pipeMouth } from "./flames/keep.js";
import { pyro } from "./flames/pyro.js";
export { instrument, outfitOf, memberPose } from "./flames/band.js";
import { conduct } from "./flames/band.js";
import { singerPose } from "./rig/singer.js";

// The singers keep their own articulation, posture and timing while singing.
// In the instrumental breaks they turn to the soloists and lead the crowd.
export const poseOf =
  () =>
  (id, t, show, state, { score }) => {
    const kind = id.split("-").at(-1);
    const role = { crown: "scream", root: "body", west: "gang", east: "gang" }[kind] ?? kind;
    return conduct(kind, t, show, score, singerPose(role, t, score, state));
  };

// Only loaded for this song. Use the shared rig, renderer, lights and trace sampler.
export function scenery(T, scene, { phone, renderer, score, hemi, keyLight, rimLight, flareLights }) {
  const world = group(T, scene, "Through the Fire and Flames");
  const map = glowMap(T);
  const sky = atmosphere(T, world),
    sparks = cinders(T, world, phone);
  const stage = keep(T, world, map);
  const display = pyro(T, world, score, phone);
  const spots = footlights(T, world);
  // Reuse the same two jets for the organ and the dragons. The source
  // comes from this frame's pose, so seeking back also clears the mouths.
  const twins = [-1, 1].map((side, i) => {
    const animate = dragon(T, world, side, map);
    const pipe = new T.Vector3(...pipeMouth(side));
    const jet = plume(T, world, side > 0);
    const target = new T.Vector3();
    return (show) => {
      const from = animate(show) ?? pipe;
      target.fromArray(show.crossing);
      target.x = -side * (0.82 + 1.85 * (1 - show.jets[1 - i]));
      jet(from, target, 1.84 + show.impact, show.jets[i], show.reduced ? 0 : show.t);
    };
  });
  const warm = new T.Color(0x6e2844),
    cold = new T.Color(0x204477);
  const copper = new T.Color(0xff7729),
    ice = new T.Color(0x3ad6ff);
  scene.fog.density = 0.028;
  hemi.color.set(0xffe6ff);
  hemi.groundColor.set(0xd05350);
  hemi.intensity = 1.27;
  keyLight.position.set(3, 9, 6);
  keyLight.color.set(0xffecd1);
  keyLight.intensity = 2.21;
  rimLight.position.set(-3, 7, -9);
  rimLight.intensity = 3.05;
  flareLights[0].color.copy(copper);
  flareLights[1].color.copy(ice);
  return {
    update(t, reduced, _haze, band) {
      const show = showAt(t, score, reduced);
      show.whistles = ["shriek", "howl"].map((id) =>
        !reduced && band ? band.sampler.state(id, t).drive : { l: 0, f: 0 },
      );
      sky(show);
      spots(show);
      stage(show, band);
      twins.forEach((animate) => animate(show));
      sparks(show, renderer.domElement.height);
      display(show, renderer.domElement.height, band);
      scene.fog.color.copy(warm).lerp(cold, show.cold);
      rimLight.color.copy(copper).lerp(ice, show.cold);
      hemi.groundColor.copy(warm).lerp(cold, show.cold);
      for (let j = 0; j < 2; j++) {
        const light = flareLights[j];
        light.position.set(j ? 3.7 : -3.7, 3.4, 1.7);
        light.intensity = 16 + show.jets[j] * 28 + show.chorus * 8 + show.kick * 5;
      }
    },
    dispose() {
      disposeTree(world);
      map.dispose();
    },
  };
}
