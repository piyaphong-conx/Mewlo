import { defineConfig, exports, bindings } from "cf/config";
import * as entrypoint from "./worker.js" with { type: "cf-worker" };
export default defineConfig({worker:{
 name: process.env.MEWLO_LEGACY === "1" ? "max-music-guest" : "mewlo",compatibilityDate:"2026-11-01",entrypoint,
 env:{RELAY_SECRET:bindings.secret()},
 exports:{Bridge:exports.durableObject({storage:"sqlite"})}
}})
