import test from "node:test";
import assert from "node:assert/strict";
import { parseJobDescription } from "../src/lib/services/jobDescriptionParser.ts";
import { mapParsedJobDescription } from "../src/lib/services/jobFieldMapper.ts";

test("Full Amazon JD: Accurate section mapping without Markdown artifacts", () => {
  const jdText = `Job Title: Programmer Analyst Intern – 2027

Company: Amazon

Company Website URL: https://www.amazon.jobs/

Category: Internships, Software Engineering Jobs

Work Mode: Not specified

Employment Type: Internship (Full-Time Commitment)

Experience Level: Student / Internship

Location: Multiple locations across India, including Hyderabad

Salary / Stipend: Not specified

Official Application URL: https://www.amazon.jobs/en/jobs/10506542/programmer-analyst-intern-2027

About the Role:
\`\`\`text
1. Work on large-scale, highly available applications and internal tools.
2. Develop technology solutions to support business and operational requirements.
3. Perform service integrations and support architectural migrations.
4. Modify internal tools, troubleshoot applications, and automate manual processes.
5. Collaborate with business teams, technical stakeholders, and software engineers.
6. Receive technical mentorship and one-to-one guidance from an assigned manager.
\`\`\`

Key Responsibilities:
- Work with managers and teams to define project milestones and deliverables.
- Participate in daily scrums and development team reviews.
- Support platform migrations and configuration activities.
- Modify internal tools and service-level applications.
- Debug and troubleshoot system and application issues.
- Write code, develop unit tests, and integrate software components.
- Gather, analyze, communicate, and validate software requirements.
- Work with Amazon engineering tools and AWS services, including S3, DynamoDB, and EC2.

Eligibility & Required Qualifications:
- Currently pursuing or have completed a Bachelor's degree in Computer Science, Engineering, or an equivalent field.
- Strong understanding of Computer Science fundamentals, including Data Structures, Algorithms, Problem Solving, and Coding.
- Ability to write clean code and solve basic data structure and algorithm problems.
- Proficiency in at least one programming or scripting language.
- Experience building software applications through internships, academic projects, hackathons, or personal projects.
- Ability to read, understand, debug, and troubleshoot existing code.
- Understanding of software engineering practices, including design, testing, version control, documentation, build, deployment, and operations.
- Must be available for the entire internship duration on a full-time basis.
- A university-signed declaration confirming availability for the full internship duration is required for the internship offer.

Required Technical Skills & Tools:
Java (preferred), C++, C#, Python, SQL, Perl, XML, Ruby, Data Structures, Algorithms, Problem Solving, Debugging, Unit Testing, Version Control, Software Development

Preferred Qualifications:
- Exposure to web services and modern web technologies.
- Knowledge of schedulers, workflows, state machines, multithreading, and networking protocols.
- Exposure to AWS services such as S3 and DynamoDB.
- Ability to develop simple and effective solutions without over-engineering.
- Strong initiative and ownership.
- Effective verbal and written communication skills.

Benefits & Perks:
- Assigned technical mentor.
- One-to-one guidance from the manager.
- Opportunity to collaborate with experienced engineers.
- Exposure to large-scale applications and AWS technologies.

Additional Information:
- Job ID: 10506542
- Hiring Entity: ADCI HYD 13 SEZ
- Applications may be considered for multiple locations across India, including Hyderabad.
- Full-time commitment is mandatory throughout the internship.
- Academic projects, classes, other internships, and employment must not conflict with the internship schedule.
- Examination-related absences must be communicated to the hiring manager in advance.`;

  const parsed = parseJobDescription(jdText);
  const mapped = mapParsedJobDescription(parsed);

  // 1. Metadata checks
  assert.equal(mapped.title, "Programmer Analyst Intern – 2027");
  assert.equal(mapped.companyName, "Amazon");
  assert.equal(mapped.websiteUrl, "https://www.amazon.jobs/");
  assert.equal(mapped.applicationUrl, "https://www.amazon.jobs/en/jobs/10506542/programmer-analyst-intern-2027");
  assert.equal(mapped.employmentType, "INTERNSHIP");
  assert.equal(mapped.salaryRange, "", "Salary should be empty string when 'Not specified'");

  // 2. About the Role checks
  assert.ok(mapped.aboutRole.includes("1. Work on large-scale"), "About role includes item 1");
  assert.ok(mapped.aboutRole.includes("2. Develop technology solutions"), "About role includes item 2");
  assert.ok(mapped.aboutRole.includes("6. Receive technical mentorship"), "About role includes item 6");
  assert.ok(!mapped.aboutRole.includes("```"), "About role must NOT contain raw code fences (```)");
  assert.ok(!mapped.aboutRole.includes("**"), "About role must NOT contain raw bold asterisks (**)");

  // 3. Section counts and item placements
  const respSection = mapped.sections.find((s) => s.id === "responsibilities");
  assert.ok(respSection, "Responsibilities section exists");
  assert.equal(respSection.items.length, 8, "Responsibilities should have all 8 items");
  assert.equal(respSection.items[0], "Work with managers and teams to define project milestones and deliverables.");
  assert.equal(respSection.items[7], "Work with Amazon engineering tools and AWS services, including S3, DynamoDB, and EC2.");

  const qualSection = mapped.sections.find((s) => s.id === "requiredQualifications");
  assert.ok(qualSection, "Qualifications section exists");
  assert.equal(qualSection.items.length, 9, "Qualifications should have all 9 items");
  assert.equal(qualSection.items[0], "Currently pursuing or have completed a Bachelor's degree in Computer Science, Engineering, or an equivalent field.");
  assert.ok(
    !qualSection.items.some((i) => i.includes("Perform service integrations")),
    "Qualifications must NOT contain items from About the Role"
  );

  const skillsSection = mapped.sections.find((s) => s.id === "requiredSkills");
  assert.ok(skillsSection, "Technical Skills section exists");
  assert.ok(skillsSection.items.length >= 1, "Skills section has items");

  const prefSection = mapped.sections.find((s) => s.id === "preferredQualifications");
  assert.ok(prefSection, "Preferred Qualifications section exists");
  assert.equal(prefSection.items.length, 6, "Preferred Qualifications should have 6 items");

  const perksSection = mapped.sections.find((s) => s.id === "benefits");
  assert.ok(perksSection, "Benefits & Perks section exists");
  assert.equal(perksSection.items.length, 4, "Benefits & Perks should have 4 items");

  const additionalInfoSection = mapped.sections.find((s) => s.title.includes("Additional Information"));
  assert.ok(additionalInfoSection, "Additional Information preserved as custom section");
  assert.equal(additionalInfoSection.items.length, 6, "Additional Information has all 6 items");
});
