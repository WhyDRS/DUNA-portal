import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { demoRecords, detailPage, homePage, recordPath, governanceHome, governanceDetail, governancePath, memberDirectory, memberDetail } from "./pages.mjs";

import { configuration, readGovernance } from "./tansu.mjs";
import { demoMembers, directoryRecords, memberPath } from "./member-directory.mjs";

const project = fileURLToPath(new URL("../", import.meta.url));
const dist = join(project, "dist");
const config = configuration(process.env);
const snapshot = config && await readGovernance(config);
if (snapshot) snapshot.observedAt = Date.now();
const pages = new Map([["/", snapshot ? governanceHome(snapshot) : homePage(demoRecords)]]);
const members = snapshot ? [] : directoryRecords(demoMembers, demoRecords);
if (!snapshot) {
  pages.set("/members/", memberDirectory(members));
  for (const member of members) pages.set(memberPath(member), memberDetail(member));
}
for (const item of snapshot?.proposals ?? demoRecords) {
  const route = snapshot ? governancePath(item) : recordPath(item);
  if (pages.has(route)) throw new Error(`Duplicate route: ${route}`);
  pages.set(route, snapshot ? governanceDetail(snapshot, item) : detailPage(item, { member: members.find(member => member.contributions.includes(item)) }));
}
await rm(dist, { recursive: true, force: true });
for (const [route, html] of pages) {
  const directory = join(dist, route);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "index.html"), html);
}
for (const asset of ["style.css", "theme.js"]) await cp(join(project, "src", asset), join(dist, asset));

if (!snapshot) await cp(join(project, "src/evidence"), join(dist, "evidence"), { recursive: true });
