// Story body = Markdown + simple block directives on their own line, e.g.
//   {{video https://…mp4}}  {{youtube https://youtu.be/…}}      {{embed https://x.com/…}}     {{audio https://…mp3}}
//   {{image https://… | caption | credit}}   {{quote text | who}}     {{related story-slug}}
//   {{poll <poll-id>}}   {{ad}}   {{source Document name | https://…}}
//   {{timeline}}  2024-06-01 | What happened  …  {{/timeline}}
export type Block =
  | { type: "md"; text: string }
  | { type: "youtube" | "embed" | "audio" | "video"; url: string }
  | { type: "image"; url: string; caption?: string; credit?: string }
  | { type: "quote"; text: string; who?: string }
  | { type: "related"; slug: string }
  | { type: "poll"; id: string }
  | { type: "ad" }
  | { type: "source"; name: string; url?: string }
  | { type: "timeline"; items: { when: string; what: string }[] };

const LINE = /^\{\{\s*(\w+)(?:\s+(.*?))?\s*\}\}\s*$/;
const safeUrl = (u?: string) => (u && /^https:\/\//.test(u.trim()) ? u.trim() : undefined);

export function parseBlocks(body: string): Block[] {
  const out: Block[] = [];
  let md: string[] = [];
  const flush = () => { if (md.join("").trim()) out.push({ type: "md", text: md.join("\n") }); md = []; };
  const lines = body.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(LINE);
    if (!m) { md.push(lines[i]); continue; }
    const [, name, rawArgs = ""] = m;
    const args = rawArgs.split("|").map((s) => s.trim());
    let block: Block | null = null;
    switch (name.toLowerCase()) {
      case "youtube": case "embed": case "audio": case "video": { const url = safeUrl(args[0]); if (url) block = { type: name.toLowerCase() as "youtube", url }; break; }
      case "image": { const url = safeUrl(args[0]); if (url) block = { type: "image", url, caption: args[1] || undefined, credit: args[2] || undefined }; break; }
      case "quote": if (args[0]) block = { type: "quote", text: args[0], who: args[1] || undefined }; break;
      case "related": if (args[0]) block = { type: "related", slug: args[0] }; break;
      case "poll": if (/^[0-9a-f-]{36}$/i.test(args[0] ?? "")) block = { type: "poll", id: args[0] }; break;
      case "ad": block = { type: "ad" }; break;
      case "source": if (args[0]) block = { type: "source", name: args[0], url: safeUrl(args[1]) }; break;
      case "timeline": {
        const items: { when: string; what: string }[] = [];
        let j = i + 1;
        for (; j < lines.length && !/^\{\{\s*\/timeline\s*\}\}\s*$/.test(lines[j]); j++) {
          const [when, ...rest] = lines[j].split("|");
          if (when?.trim() && rest.join("|").trim()) items.push({ when: when.trim(), what: rest.join("|").trim() });
        }
        i = j;
        if (items.length) block = { type: "timeline", items };
        break;
      }
    }
    if (block) { flush(); out.push(block); } else md.push(lines[i]);
  }
  flush();
  return out;
}

export const relatedSlugs = (blocks: Block[]) => blocks.flatMap((b) => (b.type === "related" ? [b.slug] : []));
