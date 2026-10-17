import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

test("Content Audit 1: All 10 blog posts exist, have required metadata and accurate pricing", () => {
  const blogPostsFile = fs.readFileSync(path.join(ROOT, "src/lib/data/blogPosts.ts"), "utf8");

  // Check no outdated trial numbers remain
  assert.ok(
    !blogPostsFile.includes("₹95"),
    "blogPosts.ts must not contain obsolete ₹95 pricing"
  );
  assert.ok(
    !blogPostsFile.includes("3 sessions"),
    "blogPosts.ts must not state '3 sessions' free trial; Veyrai offers 1 free lifetime interview"
  );

  // Check for the 10 known blog posts
  const slugs = [
    "what-is-an-ai-interview",
    "best-way-to-practice-ai-interviews",
    "ai-interview-vs-mock-interview",
    "how-to-prepare-for-an-ai-ml-interview",
    "how-to-prepare-for-a-genai-interview",
    "how-ai-interviewers-evaluate-candidates",
    "how-to-practice-technical-interviews-with-ai",
    "ai-interview-questions",
    "common-ai-interview-mistakes",
    "how-voice-ai-is-changing-interview-practice",
  ];

  for (const slug of slugs) {
    assert.ok(
      blogPostsFile.includes(`slug: "${slug}"`),
      `blogPosts.ts must contain post with slug: ${slug}`
    );
  }
});

test("Content Audit 2: MarkdownRenderer component exists and exports formatting helpers", () => {
  const rendererPath = path.join(ROOT, "src/components/ui/MarkdownRenderer.tsx");
  assert.ok(fs.existsSync(rendererPath), "MarkdownRenderer.tsx must exist");

  const content = fs.readFileSync(rendererPath, "utf8");
  assert.ok(content.includes("export function MarkdownRenderer"), "Must export MarkdownRenderer");
  assert.ok(content.includes("export function renderInlineContent"), "Must export renderInlineContent");
  assert.ok(content.includes("export function formatMathExpression"), "Must export formatMathExpression");

  // Verify LaTeX and math transformations
  assert.ok(content.includes("\\rightarrow"), "Must handle \\rightarrow");
  assert.ok(content.includes("\\cdot"), "Must handle \\cdot");
  assert.ok(content.includes("\\sqrt"), "Must handle \\sqrt");
});

test("Content Audit 3: Blog slug page renders content with MarkdownRenderer", () => {
  const blogSlugPage = fs.readFileSync(path.join(ROOT, "src/app/blog/[slug]/page.tsx"), "utf8");

  assert.ok(
    blogSlugPage.includes('import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer"'),
    "Blog slug page must import MarkdownRenderer"
  );
  assert.ok(
    blogSlugPage.includes("<MarkdownRenderer"),
    "Blog slug page must render post.content using MarkdownRenderer"
  );
  assert.ok(
    !blogSlugPage.includes("post.content.split(\"\\n\\n\").map"),
    "Blog slug page must not use naive string split without formatting parser"
  );
});

test("Content Audit 4: Interview report page renders summaries and remediations cleanly", () => {
  const reportPage = fs.readFileSync(path.join(ROOT, "src/app/interviews/[id]/report/page.tsx"), "utf8");

  assert.ok(
    reportPage.includes('import { MarkdownRenderer, renderInlineContent } from "@/components/ui/MarkdownRenderer"'),
    "Report page must import MarkdownRenderer and renderInlineContent"
  );
  assert.ok(
    reportPage.includes("selectedExercise"),
    "Report page must include selectedExercise state for full curriculum view"
  );
  assert.ok(
    reportPage.includes("<MarkdownRenderer content={selectedExercise.content} />"),
    "Report page must render selected exercise with MarkdownRenderer"
  );
});

test("Content Audit 5: AI Mock Interview page has accurate pricing", () => {
  const aiMockPage = fs.readFileSync(path.join(ROOT, "src/app/ai-mock-interview/page.tsx"), "utf8");

  assert.ok(
    !aiMockPage.includes("Free trial (3 sessions) / ₹95"),
    "ai-mock-interview must not contain outdated 3 sessions / ₹95 text"
  );
  assert.ok(
    aiMockPage.includes("1 Free Interview / From ₹75–₹100 per session"),
    "ai-mock-interview must reflect current 1 Free Interview and ₹75–₹100 pricing"
  );
});

test("Content Audit 6: Blog in-article CTA matches exact free interview entitlement", () => {
  const blogSlugPage = fs.readFileSync(path.join(ROOT, "src/app/blog/[slug]/page.tsx"), "utf8");

  assert.ok(
    !blogSlugPage.includes("3 Credits"),
    "Blog slug page must not display obsolete '3 Credits' text"
  );
  assert.ok(
    blogSlugPage.includes("Start 1 Free Interview"),
    "Blog slug page CTA must display 'Start 1 Free Interview'"
  );
});
