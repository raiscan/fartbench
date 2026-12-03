import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../web/chimera-plate.js", import.meta.url), "utf8");

test("a resting guest draws its detailed head when the renderer arrives during playback", () => {
  const window = {};
  runInNewContext(source, { window });
  const gradient = { addColorStop() {} };
  const context = new Proxy({
    createLinearGradient: () => gradient,
    measureText: () => ({ width: 1 }),
  }, {
    get: (target, key) => target[key] ?? (() => {}),
  });
  const rest = { jaw: 0.2, lipAp: 0.1 };
  const plate = new window.GuestPlate({ width: 320, height: 180, getContext: () => context }, { rest });
  plate.draw(0, null);

  const poses = [];
  window.__chimeraMakeHead = () => ({ draw: (pose) => poses.push(pose) });
  expect(plate.needsHead).toBe(true);
  plate.draw(100, null);
  expect(poses).toEqual([rest]);

  const singing = { jaw: 0.6, lipAp: 0.4 };
  plate.draw(160, { a: singing, level: 0.5 });
  plate.draw(220, null);
  expect(poses).toEqual([rest, singing, singing]);
});
