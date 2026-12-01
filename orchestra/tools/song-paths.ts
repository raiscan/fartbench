import { join } from "node:path";
import { getSong } from "../web/songs.js";

export const ROOT = join(import.meta.dir, "..");
const songArg = process.argv.indexOf("--song");
export const songOption = songArg < 0 ? [] : process.argv.slice(songArg, songArg + 2);
if (songOption.length === 1 || songOption[1]?.startsWith("--")) throw new Error("--song needs a song id");
export const song = getSong(songOption[1]);
export const SCORE = join(ROOT, song.score);
export const MEDIA = process.env.ORCH_MEDIA || join(ROOT, "web", song.media);
