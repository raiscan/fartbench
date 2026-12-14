import { disposeTree, glowMap, group } from "./flames/geometry.js";
import { playAt } from "./yodel/play.js";
import { night } from "./yodel/sky.js";
import { musicBox } from "./yodel/box.js";
import { festival } from "./yodel/finale.js";
import { lighting } from "./yodel/lighting.js";
import { heist } from "./yodel/heist.js";
import { hearth } from "./yodel/hearth.js";
import { flyingRam } from "./yodel/ram.js";
export { outfitOf } from "./yodel/costumes.js";
export { poseOf, memberPose } from "./yodel/acting.js";

export function scenery(T, scene, { phone, renderer, score, hemi, keyLight, rimLight, flareLights }) {
  const world = group(T, scene, "Yo-de-lay-ee-RAM-ee-oo!");
  const map = glowMap(T);
  const sky = night(T, world, phone);
  let logs;
  const stage = musicBox(T, world, (wood, trim, buds) => {
    logs = hearth(T, world, wood, trim, buds, map);
  });
  const ram = flyingRam(T, world, map);
  const props = heist(T, world, map);
  const display = festival(T, world, score, phone);
  let dressed = false;
  const light = lighting(T, scene, world, map, { hemi, keyLight, rimLight, flareLights });
  return {
    update(t, reduced, _haze, band) {
      const show = playAt(score, t, reduced),
        res = renderer.domElement.height;
      sky(show, res);
      stage(show, res);
      ram(show);
      logs(show);
      light(show, res);
      display(show, res);
      if (band && !dressed) {
        band.singers.forEach(({ s, clothes }, i) => {
          s.setAccent(["#ffd685", "#ffad54", "#ff95ce", "#6fffea", "#ff86c5", "#85d6ff"][i]);
          if (!clothes) return;
          s.view.setLook({ head: false, line: 0.29, fill: "#975330", edge: 0.42 });
          // The carved faces follow CHIMERA's articulators and expressions.
          s.worn.mount.visible = false;
          clothes.setLook({ gain: 1.57 });
        });
        band.figures.forEach((f) => f.clothes?.setLook({ gain: 1.45 }));
        dressed = true;
      }
      const santa = band?.singers.find((g) => g.guest.id === "yodel-santa");
      if (santa) santa.group.visible &&= t > 5.3;
      props(show, band);
    },
    dispose() {
      disposeTree(world);
      map.dispose();
    },
  };
}
