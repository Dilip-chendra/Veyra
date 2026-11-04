import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

test("React Hook Order & Modal Mounting Integrity in Admin Jobs", async () => {
  const smartPastePath = path.resolve("src/components/admin/SmartPasteJobModal.tsx");
  const editJobPath = path.resolve("src/components/admin/EditJobModal.tsx");
  const adminJobsPagePath = path.resolve("src/app/admin/jobs/page.tsx");

  const smartPasteContent = fs.readFileSync(smartPastePath, "utf-8");
  const editJobContent = fs.readFileSync(editJobPath, "utf-8");
  const adminJobsPageContent = fs.readFileSync(adminJobsPagePath, "utf-8");

  // 1. SmartPasteJobModal uses outer wrapper returning null if !isOpen, with all hooks inside SmartPasteJobModalContent
  assert.match(
    smartPasteContent,
    /export function SmartPasteJobModal\(props:\s*SmartPasteJobModalProps\)\s*\{\s*if\s*\(!props\.isOpen\)\s*return null;\s*return\s*<SmartPasteJobModalContent/,
    "SmartPasteJobModal must use wrapper pattern so hooks are not conditionally called across renders"
  );

  // 2. EditJobModal uses outer wrapper returning null if !isOpen || !job, with all hooks inside EditJobModalContent
  assert.match(
    editJobContent,
    /export function EditJobModal\(props:\s*EditJobModalProps\)\s*\{\s*if\s*\(!props\.isOpen\s*\|\|\s*!props\.job\)\s*return null;\s*return\s*<EditJobModalContent/,
    "EditJobModal must use wrapper pattern so hooks are not conditionally called across renders"
  );

  // 3. Admin jobs page mounts modals conditionally
  assert.match(
    adminJobsPageContent,
    /\{showSmartPasteModal\s*&&\s*\(?\s*<SmartPasteJobModal/,
    "Admin jobs page must conditionally mount SmartPasteJobModal only when showSmartPasteModal is true"
  );
  assert.match(
    adminJobsPageContent,
    /\{editingJob\s*&&\s*\(?\s*<EditJobModal/,
    "Admin jobs page must conditionally mount EditJobModal only when editingJob is truthy"
  );
});
