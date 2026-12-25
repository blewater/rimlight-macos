export interface Edit {
  file: string;
  find: string | RegExp;
  replace: string;
}

const HTML = "index.html";
const GAME = "assets/index-7IR6YfCS.js";

/** Every difference between the original game and the app. */
export const EDITS: readonly Edit[] = [
  // claude.ai injects its page runtime when it serves the game.
  { file: HTML, find: /<!-- frame-runtime -->[\s\S]*?<!-- \/frame-runtime -->/, replace: "" },
  // Preloading one song saves a round trip on the web. From disk it saves
  // nothing, and removing it lets the security policy ban inline scripts.
  { file: HTML, find: /\n\s*<script>\s*try\{var v=JSON[\s\S]*?<\/script>/, replace: "" },

  // Online play needs claude.ai to connect the players.
  {
    file: GAME,
    find: '{id:"online",word:"Online",line:"Somebody out there thinks they can guard you.",to:{name:"online"}},',
    replace: "",
  },
  { file: GAME, find: "Everything stops. Online it goes on without you.", replace: "Everything stops." },

  // There is no connection, no page to reload and no browser to configure.
  {
    file: GAME,
    find: " did not load. Check your connection and try again.",
    replace: " did not load. Quit and reopen the game to try again.",
  },
  {
    file: GAME,
    find: "Turn on hardware acceleration in your browser settings, or try a current version of Chrome, Edge, Firefox or Safari.",
    replace: "This Mac could not start it.",
  },
  {
    file: GAME,
    find: "If they are not, reload the page.",
    replace: "If they are not, quit and reopen the game.",
  },
  {
    file: GAME,
    find: "The game could not finish loading. Reload the page to try again.",
    replace: "The game could not finish loading. Quit and reopen it to try again.",
  },
  {
    file: GAME,
    find: "The game could not start. Reload the page to try again.",
    replace: "The game could not start. Quit and reopen it to try again.",
  },
  {
    file: GAME,
    find: "Your browser does not let me save. Everything lasts for this visit only.",
    replace: "The game cannot save. Everything lasts until you quit.",
  },
];

/**
 * Applies the edits for one file. An edit that does not match exactly once
 * means the original changed underneath it, so that is an error.
 */
export function applyEdits(file: string, text: string, edits: readonly Edit[] = EDITS): string {
  for (const edit of edits) {
    if (edit.file !== file) continue;
    const pattern = typeof edit.find === "string" ? RegExp.escape(edit.find) : edit.find.source;
    const matches = text.match(new RegExp(pattern, "g"))?.length ?? 0;
    if (matches !== 1) throw new Error(`${file}: expected 1 match, found ${matches}: ${edit.find}`);
    text = text.replace(edit.find, () => edit.replace);
  }
  return text;
}
