import { defineConfig } from "wxt";

export default defineConfig({
  // Runs `ext-localize check` after every build: `wxt build` and `wxt zip`
  // fail on errors, `wxt dev` only prints them.
  modules: ["ext-localize/wxt"],
  manifest: {
    name: "__MSG_extName__",
    description: "__MSG_extDescription__",
    default_locale: "en",
  },
});
