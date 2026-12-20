import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { demoRecords, detailPage, homePage, recordPath } from "./pages.mjs";

const project = fileURLToPath(new URL("../", import.meta.url));
const dist = join(project, "dist");
const pages = new Map([["/", homePage(demoRecords)]]);
for (const record of demoRecords) {
  const route = recordPath(record);
  if (pages.has(route)) throw new Error(`Duplicate route: ${route}`);
  pages.set(route, detailPage(record));
}
await rm(dist, { recursive: true, force: true });
for (const [route, html] of pages) {
  const directory = join(dist, route);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "index.html"), html);
}
await cp(join(project, "src/style.css"), join(dist, "style.css"));
