// Types for the WXT module (import "ext-localize/wxt"). Written by hand: the
// package is built without declarations, and this file also adds the
// `extLocalize` key to WXT's config type.

export interface ExtLocalizeWxtOptions {
  /** Set to false to turn the module off. Default: true. */
  enabled?: boolean;
  /** Config file, relative to the WXT project root. Default: .localizer/config.json, if it exists. */
  config?: string;
  /** Warnings fail the build too (same as `check --strict`). Default: false. */
  strict?: boolean;
  /** Set to false to only print the problems: `wxt build` and `wxt zip` then never fail. Default: true. */
  failBuild?: boolean;
  /** Run during `wxt dev` (problems are printed, the dev server keeps running). Default: true. */
  dev?: boolean;
  /** Level for stale translations (`check --stale`). Default: "warning". */
  stale?: "error" | "warning" | "off";
  /** Stores whose listing limits apply, for example "chrome,firefox" (`check --store`). Default: from the config. */
  store?: string;
}

declare const extLocalize: {
  name: string;
  configKey: "extLocalize";
  setup(wxt: unknown, options?: ExtLocalizeWxtOptions): void;
};
export default extLocalize;

declare module "wxt" {
  interface InlineConfig {
    /** Options for the ext-localize WXT module ("ext-localize/wxt"). */
    extLocalize?: ExtLocalizeWxtOptions;
  }
}
