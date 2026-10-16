import fs from "fs";
import path from "path";

function checkTitles(dir) {
  const files = fs.readdirSync(dir, { withFileTypes: true });
  for (const f of files) {
    const full = path.join(dir, f.name);
    if (f.isDirectory() && !f.name.startsWith(".")) checkTitles(full);
    else if (f.name === "page.tsx") {
      const c = fs.readFileSync(full, "utf8");
      const m = c.match(/title:\s*["']([^"']+)["']/);
      if (m && (m[1].endsWith("| Veyrai") || m[1].includes("Veyrai —"))) {
        console.log(full, "-> title:", m[1]);
      }
    }
  }
}

checkTitles("src/app");
