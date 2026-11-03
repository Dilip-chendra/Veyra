import fs from "fs";
import path from "path";

function getAllFiles(dir, exts, fileList = []) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) {
      if (file !== "node_modules" && file !== ".next" && file !== ".git") {
        getAllFiles(filePath, exts, fileList);
      }
    } else if (exts.includes(path.extname(file))) {
      fileList.push(filePath);
    }
  }
  return fileList;
}

const files = getAllFiles("src", [".tsx", ".ts"]);
console.log(`Auditing ${files.length} source files for unsafe client patterns...`);

const issues = [];

files.forEach((file) => {
  const content = fs.readFileSync(file, "utf8");
  const isClient = content.includes('"use client"') || content.includes("'use client'");

  // 1. Unsafe localStorage/sessionStorage outside try/catch or in useState initializer
  const lines = content.split("\n");
  lines.forEach((line, index) => {
    const lineNum = index + 1;

    // Direct localStorage access in useState or component body without try-catch
    if (
      (line.includes("localStorage.getItem") || line.includes("sessionStorage.getItem")) &&
      !line.includes("try") &&
      !content.slice(Math.max(0, content.indexOf(line) - 100), content.indexOf(line)).includes("try {")
    ) {
      // Check if it's inside a try block
      let hasTry = false;
      for (let i = Math.max(0, index - 5); i < index; i++) {
        if (lines[i].includes("try {")) hasTry = true;
      }
      if (!hasTry) {
        issues.push({
          file,
          lineNum,
          type: "UNGUARDED_STORAGE_ACCESS",
          snippet: line.trim(),
        });
      }
    }

    // Direct window or document access in top-level or render without typeof check
    if (isClient) {
      if (
        (line.includes("window.") || line.includes("document.")) &&
        !line.includes("typeof window") &&
        !line.includes("typeof document") &&
        !line.includes("//")
      ) {
        // Check if inside useEffect or event handler
        let insideHook = false;
        for (let i = Math.max(0, index - 30); i < index; i++) {
          if (
            lines[i].includes("useEffect(") ||
            lines[i].includes("useCallback(") ||
            lines[i].includes("useLayoutEffect(") ||
            lines[i].includes("const handle") ||
            lines[i].includes("function handle") ||
            lines[i].includes("onClick") ||
            lines[i].includes("onSubmit")
          ) {
            insideHook = true;
          }
        }
        if (!insideHook && (line.includes("const ") || line.includes("let ") || line.includes("return "))) {
          issues.push({
            file,
            lineNum,
            type: "RENDER_PHASE_WINDOW_ACCESS",
            snippet: line.trim(),
          });
        }
      }
    }
  });
});

console.log(`\nFound ${issues.length} potential crash vectors:`);
issues.forEach((iss, i) => {
  console.log(`\n[${i + 1}] ${iss.type} in ${iss.file}:${iss.lineNum}`);
  console.log(`    ${iss.snippet}`);
});
