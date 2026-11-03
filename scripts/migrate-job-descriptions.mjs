import "dotenv/config";
import { db } from "../src/lib/db.ts";
import { syncSectionsToJobData } from "../src/lib/data/jobSections.ts";

const JOB_MIGRATIONS = {
  "tata-cliq-fashion-intern-data-analyst": {
    responsibilities: [
      "Work with large datasets to extract, clean, and analyze data",
      "Write efficient SQL queries to retrieve and manipulate data",
      "Perform data analysis using Excel and Python",
      "Build dashboards and visual reports using Tableau and Power BI",
      "Support business teams with insights and data-driven recommendations",
      "Ensure data accuracy and maintain data quality standards",
    ],
    requiredQualifications: [
      "Pursuing or recently completed a degree in Engineering, Computer Science, Statistics, Economics, or related field",
      "Strong understanding of SQL queries, joins, and aggregations",
      "Proficiency in Microsoft Excel (advanced functions, pivot tables, data analysis)",
      "Basic knowledge of Python (Pandas, NumPy preferred)",
      "Experience with Tableau or Power BI dashboard creation and visualization",
      "Basic understanding of data warehousing and ETL concepts",
    ],
    requiredSkills: ["SQL", "Python", "Tableau", "Power BI", "Excel", "Data Analysis", "ETL"],
    benefits: [
      "Hands-on mentorship from senior data analysts and product leaders",
      "Experience working with enterprise-scale fashion e-commerce datasets",
      "Internship certificate and competitive monthly stipend",
    ],
  },
  "enterpret-software-engineering-intern": {
    responsibilities: [
      "Design, develop and maintain scalable backend services and serverless architectures",
      "Build and optimize high-throughput data processing and NLP inference pipelines",
      "Integrate backend services with AWS cloud infrastructure and vector databases",
      "Collaborate with cross-functional teams to ship AI-native customer intelligence features",
      "Participate in architecture discussions, code reviews, and production deployments",
    ],
    requiredQualifications: [
      "Pursuing B.Tech/B.E or equivalent degree in Computer Science, Software Engineering or related discipline",
      "Solid foundation in Data Structures, Algorithms, and Object-Oriented Design",
      "Strong proficiency in modern backend languages (Python, Go, or TypeScript)",
      "Familiarity with cloud platforms (AWS), Docker, and RESTful API architecture",
      "Passion for AI engineering, Natural Language Processing, and distributed systems",
    ],
    requiredSkills: ["Python", "Go", "AWS", "Docker", "Serverless", "NLP", "REST APIs", "PostgreSQL"],
    benefits: [
      "Work directly with Sequoia- and Kleiner Perkins-backed AI engineering leaders",
      "Direct ownership of production systems serving Canva, Notion, and global enterprises",
      "High-probability Pre-Placement Offer (PPO) for top performing interns",
    ],
  },
  "sprinto-ai-implementation-intern": {
    responsibilities: [
      "Assist engineering teams in identifying and solving challenges related to AI development",
      "Support the development and optimization of AI infrastructure, including pipelines for model training and evaluation",
      "Contribute to centralized AI services, including document parsing, search tools, and LLM integrations",
      "Evaluate system performance and help identify opportunities for optimization",
      "Collaborate with engineers, data scientists, and product teams on developer tools",
    ],
    requiredQualifications: [
      "Currently pursuing a degree in Computer Science, Engineering, Data Science, or a related technical field",
      "Basic understanding of machine learning, data processing, and AI technologies",
      "Proficiency in Python programming",
      "Familiarity with machine learning frameworks such as TensorFlow, PyTorch, or Hugging Face",
      "Strong problem-solving skills and eager interest in autonomous compliance platforms",
    ],
    requiredSkills: ["Python", "Machine Learning", "LLMs", "PyTorch", "Data Pipelines", "AI Infrastructure"],
    benefits: [
      "Mentorship from founding engineering members of an autonomous trust leader",
      "Hands-on experience with modern LLMs and agentic AI architectures",
      "Competitive monthly stipend and certificate of completion",
    ],
  },
  "ge-healthcare-ai-enabled-engineering-internship": {
    responsibilities: [
      "Assist in designing and developing AI-enabled full-stack applications using Spring Boot and Angular",
      "Build and integrate RESTful APIs and implement real-time communication using WebSockets",
      "Use AI-assisted coding and debugging tools to improve development speed and code quality",
      "Develop responsive and user-friendly web interfaces using HTML, CSS and JavaScript/TypeScript",
      "Implement and manage Docker-based containerized deployments in Linux environments",
    ],
    requiredQualifications: [
      "Pursuing degree in Computer Science, Biomedical Engineering, Information Technology or related discipline",
      "Working knowledge of Java, Spring Boot, and modern web frameworks (Angular/React)",
      "Understanding of REST API design, WebSockets, and Linux commands",
      "Familiarity with Docker containerization and CI/CD pipelines",
    ],
    requiredSkills: ["Java", "Spring Boot", "Angular", "WebSockets", "Docker", "Linux", "REST APIs"],
    benefits: [
      "Global medical technology exposure impacting patient outcomes worldwide",
      "Comprehensive systems engineering mentorship and training program",
      "Competitive stipend and potential conversion opportunity",
    ],
  },
  "black-box-trainee-engineer": {
    responsibilities: [
      "Participate in technical training and on-the-job learning across IT infrastructure domains",
      "Assist with deploying and supporting AV solutions, network infrastructure, ELV systems, and data center tech",
      "Monitor infrastructure performance and troubleshoot technical issues",
      "Prepare technical documentation, reports, network diagrams, and project records",
      "Follow information security, safety, quality, and compliance standards",
    ],
    requiredQualifications: [
      "Diploma Engineering, B.Sc., BCA, BCS, MCA, or M.Sc. in Computer Engineering, IT, ECE, EE or related discipline",
      "Freshers and candidates with up to 1 year of relevant experience can apply",
      "Basic understanding of networking concepts (TCP/IP, switching, routing) and hardware infrastructure",
      "Strong technical curiosity and willingness to learn audio-visual and data center technologies",
    ],
    requiredSkills: ["Networking", "Audio Visual Systems", "ELV Systems", "Cybersecurity", "Data Center", "Hardware Troubleshooting"],
    benefits: [
      "Structured enterprise technical training program with global industry certifications",
      "Direct hands-on experience in cutting-edge enterprise infrastructure projects",
      "Full-time permanent career progression pathway",
    ],
  },
  "magica-software-engineer-flutter-intern": {
    responsibilities: [
      "Develop and maintain mobile application features using Flutter and Dart",
      "Collaborate with designers to build user-friendly interfaces and asynchronous user experiences",
      "Debug and resolve animation-related issues and mobile application performance problems",
      "Work closely with core mobile engineers to ship production-ready features",
      "Use and guide AI coding agents effectively to accelerate feature delivery",
    ],
    requiredQualifications: [
      "Practical experience with Flutter and Dart through projects, internships, or published apps",
      "Understanding of mobile application architecture (BLoC, Provider, or Riverpod)",
      "Knowledge of mobile performance optimization and smooth UI rendering",
      "Experience working with REST APIs and Firebase backend integration",
    ],
    requiredSkills: ["Flutter", "Dart", "Firebase", "REST APIs", "Mobile UI", "Animations", "Git"],
    benefits: [
      "Work directly with core engineering shipping real mobile products with AI agents",
      "High ownership of mobile application modules",
      "Flexible remote working environment and competitive stipend",
    ],
  },
  "emerson-automation-and-analytics-intern": {
    responsibilities: [
      "Design and develop automated workflows using Microsoft Power Automate to improve business efficiency",
      "Support the development of business applications using Microsoft Power Apps",
      "Create dashboards, reports, and data visualizations using Microsoft Power BI",
      "Assist with development and enhancement of internal digital portals and user experiences",
      "Support data preparation, reporting automation, and analytics initiatives using Python",
      "Integrate solutions across Microsoft 365 applications, including SharePoint, Teams, and Excel",
    ],
    requiredQualifications: [
      "Pursuing degree in Engineering, Computer Science, Data Analytics, Information Systems or related field",
      "Hands-on familiarity with Microsoft Power Platform (Power Automate, Power Apps, Power BI)",
      "Basic programming knowledge in Python and SQL",
      "Strong analytical problem-solving skills and communication capabilities",
    ],
    requiredSkills: ["Power Automate", "Power Apps", "Power BI", "Python", "SQL", "Microsoft 365", "Data Analytics"],
    benefits: [
      "Enterprise digital transformation experience at a Fortune 500 automation leader",
      "Structured mentorship and professional development opportunities",
      "Monthly stipend and practical training across Microsoft Power Platform",
    ],
  },
  "fluid-ai-python-ai-engineer-autonomous-agents": {
    responsibilities: [
      "Develop new capabilities for the Fluid AI Agentic Platform",
      "Design and implement autonomous AI agent architectures and multi-agent orchestration",
      "Build and maintain high-throughput backend components using Python and FastAPI",
      "Design reusable frameworks for AI workflows, memory management, and external tool integrations",
      "Work with modern LLMs, RAG pipelines, vector databases, and enterprise REST APIs",
    ],
    requiredQualifications: [
      "0–5 years of software development experience with strong Python engineering skills",
      "Solid foundation in Data Structures, Algorithms, and distributed system design",
      "Experience with FastAPI, AsyncIO, or modern Python backend frameworks",
      "Familiarity with LLMs, agentic orchestration, vector databases, and Docker",
    ],
    requiredSkills: ["Python", "FastAPI", "AsyncIO", "Autonomous Agents", "LLMs", "RAG", "Vector Databases", "Docker"],
    benefits: [
      "Pioneer production Agentic AI platforms for top global financial institutions",
      "100% remote flexibility across India with comprehensive healthcare coverage",
      "Generous learning allowance and access to cutting-edge AI compute infrastructure",
    ],
  },
  "finbox-intern-software-engineer": {
    responsibilities: [
      "Work on scoped development tickets and take ownership of fintech feature modules",
      "Write maintainable, well-documented code for lending infrastructure used by banks and NBFCs",
      "Collaborate with senior engineers on system design, database queries, and code reviews",
      "Participate in testing, debugging, and continuous integration workflows",
    ],
    requiredQualifications: [
      "Pursuing or completed B.Tech/B.E in Computer Science, IT or related engineering disciplines",
      "0–1 years of software engineering experience (freshers welcome)",
      "Strong understanding of programming fundamentals in JavaScript/TypeScript, Python, or Go",
      "Familiarity with relational databases (PostgreSQL/MySQL) and RESTful API development",
    ],
    requiredSkills: ["JavaScript", "TypeScript", "Node.js", "Python", "PostgreSQL", "REST APIs", "Fintech"],
    benefits: [
      "Direct mentorship from senior architects building high-scale fintech systems",
      "Hands-on experience processing billions of rupees in real-time lending pipelines",
      "Competitive monthly stipend with strong pre-placement offer (PPO) potential",
    ],
  },
  "algouniversity-academy-software-engineering-teaching-intern-1": {
    responsibilities: [
      "Deliver interactive coding sessions and mentor students in Data Structures and Algorithms",
      "Design, review, and test challenging algorithmic coding problems and test cases",
      "Build internal software tools and dashboards to track student learning analytics",
      "Conduct mock technical interviews and provide actionable behavioral and code feedback",
    ],
    requiredQualifications: [
      "Students from 2025, 2026, 2027, or 2028 graduation batches (Engineering / CS)",
      "High proficiency in Data Structures and Algorithms (competitive programming rating or strong LeetCode profile)",
      "Excellent verbal communication and passion for teaching and mentorship",
      "Strong coding abilities in C++, Java, or Python",
    ],
    requiredSkills: ["Data Structures", "Algorithms", "C++", "Java", "Python", "Competitive Programming", "Mentorship"],
    benefits: [
      "Rapidly sharpen your own algorithmic problem solving and interview communication",
      "Work alongside ex-Google, ex-Meta instructors and engineering mentors",
      "Competitive monthly stipend and physical tech workstation in Bengaluru",
    ],
  },
  "algouniversity-academy-software-engineering-teaching-intern": {
    responsibilities: [
      "Deliver interactive coding sessions and mentor students in Data Structures and Algorithms",
      "Design, review, and test challenging algorithmic coding problems and test cases",
      "Build internal software tools and dashboards to track student learning analytics",
      "Conduct mock technical interviews and provide actionable behavioral and code feedback",
    ],
    requiredQualifications: [
      "Students from 2025, 2026, 2027, or 2028 graduation batches (Engineering / CS)",
      "High proficiency in Data Structures and Algorithms (competitive programming rating or strong LeetCode profile)",
      "Excellent verbal communication and passion for teaching and mentorship",
      "Strong coding abilities in C++, Java, or Python",
    ],
    requiredSkills: ["Data Structures", "Algorithms", "C++", "Java", "Python", "Competitive Programming", "Mentorship"],
    benefits: [
      "Rapidly sharpen your own algorithmic problem solving and interview communication",
      "Work alongside ex-Google, ex-Meta instructors and engineering mentors",
      "Competitive monthly stipend and physical tech workstation in Bengaluru",
    ],
  },
  "honeywell-intern-bachelors-ai": {
    responsibilities: [
      "Assist in research and development of artificial intelligence and machine learning models for industrial automation",
      "Analyze complex industrial time-series datasets and develop predictive maintenance algorithms",
      "Collaborate with senior engineering teams on Generative AI and automated workflow prototypes",
      "Validate model accuracy, test edge-case reliability, and document technical results",
    ],
    requiredQualifications: [
      "Pursuing Bachelor's degree (B.E./B.Tech) in Computer Science, AI/ML, Data Science, or related engineering branch",
      "Strong programming foundation in Python with knowledge of machine learning libraries (scikit-learn, PyTorch)",
      "Understanding of data preprocessing, feature engineering, and statistical modeling",
      "Keen interest in industrial automation, IoT, and edge AI applications",
    ],
    requiredSkills: ["Python", "Machine Learning", "Generative AI", "Data Analysis", "Industrial Automation", "PyTorch"],
    benefits: [
      "Global industrial automation leadership experience spanning aerospace and intelligent buildings",
      "Mentorship from principal AI scientists and enterprise software architects",
      "Competitive monthly stipend and state-of-the-art innovation lab access",
    ],
  },
  "honeywell-intern-bachelors-app-eng": {
    responsibilities: [
      "Support the engineering lifecycle for Honeywell's building and industrial automation software products",
      "Design, develop, and test application software modules adhering to engineering quality standards",
      "Collaborate with cross-functional global teams on system integration and software testing",
      "Assist in troubleshooting application issues and improving automated test coverage",
    ],
    requiredQualifications: [
      "Pursuing Bachelor's degree (B.E./B.Tech) in Computer Science, Electronics, Electrical, or Instrumentation Engineering",
      "Solid foundation in Object-Oriented Programming and software engineering principles",
      "Proficiency in C++, C#, Java, or Python",
      "Strong analytical problem-solving abilities and communication skills",
    ],
    requiredSkills: ["C++", "Java", "Python", "Application Engineering", "Industrial Automation", "Testing"],
    benefits: [
      "Hands-on experience in mission-critical industrial software deployment",
      "Comprehensive training on Honeywell Accelerator frameworks and software tools",
      "Competitive stipend and potential pre-placement career pathway",
    ],
  },
  "google-software-development-engineer-university-graduate": {
    responsibilities: [
      "Design, develop, test, deploy, maintain, and enhance large-scale distributed software systems",
      "Manage individual project priorities, deadlines, and deliverables across Google core products",
      "Optimize software performance, latency, and scalability for billions of global users",
      "Collaborate across multidisciplinary engineering teams on code architecture and systems engineering",
    ],
    requiredQualifications: [
      "Bachelor's, Master's, or PhD in Computer Science or related technical field (2025–2026 graduation batch)",
      "Experience in software development in one or more general-purpose programming languages (C++, Java, Python, Go)",
      "Solid understanding of Data Structures, Algorithms, Complexity Analysis, and Computer Systems",
    ],
    requiredSkills: ["C++", "Java", "Python", "Go", "Distributed Systems", "Data Structures", "Algorithms"],
    benefits: [
      "Build world-class internet services and infrastructure impacting billions worldwide",
      "Comprehensive health coverage, on-campus amenities, and wellness benefits",
      "World-renowned engineering mentorship and global career mobility",
    ],
  },
};

async function main() {
  console.log("=== VEYRAI JOB DESCRIPTION MIGRATION ===");

  let updatedCount = 0;

  for (const [slug, data] of Object.entries(JOB_MIGRATIONS)) {
    const job = await db.job.findUnique({ where: { slug } });
    if (!job) {
      console.log(`Job with slug "${slug}" not found in DB, skipping.`);
      continue;
    }

    // Build structured sections
    const sections = [
      {
        id: "responsibilities",
        title: "Key Responsibilities",
        icon: "check-circle",
        order: 0,
        isVisible: true,
        contentType: "list",
        items: data.responsibilities,
      },
      {
        id: "requiredQualifications",
        title: "Eligibility & Required Qualifications",
        icon: "graduation-cap",
        order: 1,
        isVisible: true,
        contentType: "list",
        items: data.requiredQualifications,
      },
      {
        id: "requiredSkills",
        title: "Required Technical Skills & Tools",
        icon: "layers",
        order: 2,
        isVisible: true,
        contentType: "tags",
        items: data.requiredSkills,
      },
      {
        id: "benefits",
        title: "Benefits & Perks",
        icon: "sparkles",
        order: 3,
        isVisible: true,
        contentType: "list",
        items: data.benefits,
      },
    ];

    const synced = syncSectionsToJobData(sections);

    await db.job.update({
      where: { id: job.id },
      data: {
        responsibilities: synced.responsibilities,
        requiredQualifications: synced.requiredQualifications,
        requiredSkills: synced.requiredSkills,
        benefits: synced.benefits,
        customSections: synced.customSections,
      },
    });

    console.log(`✓ Migrated "${slug}" (${data.responsibilities.length} resp, ${data.requiredQualifications.length} quals, ${data.requiredSkills.length} skills)`);
    updatedCount++;
  }

  // Also verify all other jobs (e.g., Amazon, Atlassian, Uber, Microsoft, NVIDIA) have their customSections initialized
  const otherJobs = await db.job.findMany({
    where: {
      customSections: "[]",
    },
  });

  console.log(`Checking remaining ${otherJobs.length} jobs without customSections...`);
  for (const oj of otherJobs) {
    let resp = [];
    let quals = [];
    let pref = [];
    let skills = [];
    let benefits = [];
    try { resp = JSON.parse(oj.responsibilities || "[]"); } catch {}
    try { quals = JSON.parse(oj.requiredQualifications || "[]"); } catch {}
    try { pref = JSON.parse(oj.preferredQualifications || "[]"); } catch {}
    try { skills = JSON.parse(oj.requiredSkills || "[]"); } catch {}
    try { benefits = JSON.parse(oj.benefits || "[]"); } catch {}

    const sections = [];
    let order = 0;
    if (resp.length > 0) {
      sections.push({
        id: "responsibilities",
        title: "Key Responsibilities",
        icon: "check-circle",
        order: order++,
        isVisible: true,
        contentType: "list",
        items: resp,
      });
    }
    if (quals.length > 0) {
      sections.push({
        id: "requiredQualifications",
        title: "Eligibility & Required Qualifications",
        icon: "graduation-cap",
        order: order++,
        isVisible: true,
        contentType: "list",
        items: quals,
      });
    }
    if (skills.length > 0) {
      sections.push({
        id: "requiredSkills",
        title: "Required Technical Skills & Tools",
        icon: "layers",
        order: order++,
        isVisible: true,
        contentType: "tags",
        items: skills,
      });
    }
    if (pref.length > 0) {
      sections.push({
        id: "preferredQualifications",
        title: "Preferred Qualifications",
        icon: "award",
        order: order++,
        isVisible: true,
        contentType: "list",
        items: pref,
      });
    }
    if (benefits.length > 0) {
      sections.push({
        id: "benefits",
        title: "Benefits & Perks",
        icon: "sparkles",
        order: order++,
        isVisible: true,
        contentType: "list",
        items: benefits,
      });
    }

    if (sections.length > 0) {
      await db.job.update({
        where: { id: oj.id },
        data: {
          customSections: JSON.stringify(sections),
        },
      });
      console.log(`✓ Initialized customSections for "${oj.slug}" (${sections.length} sections)`);
    }
  }

  // Final check: count jobs with generic responsibilities
  const genericRemaining = await db.job.count({
    where: {
      responsibilities: {
        contains: "Write clean, performant, and testable code",
      },
    },
  });

  console.log(`\n=== MIGRATION SUMMARY ===`);
  console.log(`Updated jobs with verified role-specific content: ${updatedCount}`);
  console.log(`Generic responsibilities remaining in DB: ${genericRemaining}`);

  process.exit(0);
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
