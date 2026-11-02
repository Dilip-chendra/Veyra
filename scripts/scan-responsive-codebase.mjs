import fs from "fs";
import path from "path";

const ROOT_DIR = process.cwd();
const SRC_DIR = path.join(ROOT_DIR, "src");

// Patterns that violate mobile responsiveness
const RULES = [
  {
    id: "FIXED_WIDTH_PX",
    regex: /(?:^|\s)(?:w|min-w)-\[(\d+)px\]/g,
    check: (match, pxStr, fullStr) => {
      // Exclude decorative ambient blur backgrounds that are pointer-events-none or blurred
      if (fullStr.includes("pointer-events-none") || fullStr.includes("blur-") || fullStr.includes("blur[")) {
        return false;
      }
      const px = parseInt(pxStr, 10);
      return px > 320;
    },
    message: (match, pxStr) => `Fixed width '${match.trim()}' exceeds 320px mobile viewport minimum. Use max-w-[${pxStr}px] w-full instead.`,
  },
  {
    id: "STATIC_GRID_COLS",
    regex: /(?:^|\s)grid-cols-([4-9]|1[0-2])(?!\s*sm:|\s*md:|\s*lg:)/g,
    check: (match, cols, fullStr) => {
      if (fullStr.includes("hidden sm:") || fullStr.includes("hidden md:") || fullStr.includes("hidden lg:")) {
        return false;
      }
      return !fullStr.includes("grid-cols-1") && !match.includes("sm:") && !match.includes("md:") && !match.includes("lg:");
    },
    message: (match, cols) => `Grid has ${cols} columns without a mobile breakpoint (grid-cols-1). Will break on mobile viewports.`,
  },
  {
    id: "OVERFLOW_WITHOUT_CONTAINMENT",
    regex: /overflow-x-auto(?![^>]*min-w-0)/g,
    check: (match, p1, fullStr) => {
      return !fullStr.includes("min-w-0") && !fullStr.includes("w-full");
    },
    message: () => `Horizontal scroll container 'overflow-x-auto' missing 'min-w-0' or 'w-full'. Can blow out parent container to children width.`,
  },
];

function getAllTsxFiles(dir, fileList = []) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      if (file !== "node_modules" && file !== ".next" && file !== ".git") {
        getAllTsxFiles(fullPath, fileList);
      }
    } else if (file.endsWith(".tsx")) {
      fileList.push(fullPath);
    }
  }
  return fileList;
}

async function runAudit() {
  console.log("==================================================================");
  console.log("       VEYRAI COMPREHENSIVE RESPONSIVE DESIGN CODEBASE AUDIT      ");
  console.log("==================================================================\n");

  const files = getAllTsxFiles(SRC_DIR);
  console.log(`Auditing ${files.length} TSX component & page files across src/ ...\n`);

  const findings = [];
  let totalIssues = 0;

  for (const filePath of files) {
    const relativePath = path.relative(ROOT_DIR, filePath).replace(/\\/g, "/");
    const content = fs.readFileSync(filePath, "utf8");
    const lines = content.split("\n");

    const fileIssues = [];

    lines.forEach((line, lineIdx) => {
      // Search for rules
      for (const rule of RULES) {
        let match;
        const re = new RegExp(rule.regex.source, rule.regex.flags);
        while ((match = re.exec(line)) !== null) {
          if (rule.check(match[0], match[1], line)) {
            fileIssues.push({
              line: lineIdx + 1,
              ruleId: rule.id,
              snippet: line.trim().slice(0, 100),
              message: rule.message(match[0], match[1]),
            });
            totalIssues++;
          }
        }
      }

      // Check table without overflow-x-auto wrapper
      if (line.includes("<table") && !content.includes("overflow-x-auto")) {
        fileIssues.push({
          line: lineIdx + 1,
          ruleId: "TABLE_WITHOUT_HORIZONTAL_SCROLL",
          snippet: line.trim().slice(0, 100),
          message: "HTML table detected without responsive horizontal scroll wrapper (<div className='overflow-x-auto w-full min-w-0'>).",
        });
        totalIssues++;
      }
    });

    if (fileIssues.length > 0) {
      findings.push({
        file: relativePath,
        issues: fileIssues,
      });
    }
  }

  console.log(`Scan Complete: ${findings.length} files flagged with ${totalIssues} responsive issues.`);
  console.log("------------------------------------------------------------------");

  for (const f of findings) {
    console.log(`\n📄 ${f.file} (${f.issues.length} issue${f.issues.length > 1 ? "s" : ""}):`);
    for (const issue of f.issues) {
      console.log(`   [L${issue.line}] [${issue.ruleId}]: ${issue.message}`);
    }
  }

  return { totalIssues, findings };
}

runAudit();
