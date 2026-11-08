import type { ParsedResume, ExtractedProject } from "../../types/index.ts";
import zlib from "node:zlib";

export class ResumeService {
  /**
   * Deterministic, safe PDF text stream extractor using Node.js built-in zlib.
   * Handles FlateDecode compressed streams, BT...ET text blocks, Tj / TJ operators,
   * unescapes PDF character sequences, and falls back gracefully to raw string extraction.
   */
  public static extractTextFromPdfBuffer(rawBuffer: Buffer): string {
    const extractedBlocks: string[] = [];

    try {
      const rawStr = rawBuffer.toString("latin1");
      const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
      let match: RegExpExecArray | null;

      while ((match = streamRegex.exec(rawStr)) !== null) {
        const streamData = match[1];
        let decompressed: string | null = null;

        // Try decompressing with zlib.inflateSync
        try {
          const buf = Buffer.from(streamData, "latin1");
          const inflated = zlib.inflateSync(buf);
          decompressed = inflated.toString("utf-8");
        } catch {
          try {
            // Some PDFs use raw deflate without zlib header
            const buf = Buffer.from(streamData, "latin1");
            const inflated = zlib.inflateRawSync(buf);
            decompressed = inflated.toString("utf-8");
          } catch {
            // If decompression fails, check if the stream itself was plain text
            if (/BT[\s\S]*?ET/.test(streamData)) {
              decompressed = streamData;
            }
          }
        }

        if (decompressed && /BT[\s\S]*?ET/.test(decompressed)) {
          // Extract text from BT ... ET (Begin Text ... End Text) blocks
          const textBlockRegex = /BT([\s\S]*?)ET/g;
          let tbMatch: RegExpExecArray | null;
          while ((tbMatch = textBlockRegex.exec(decompressed)) !== null) {
            const blockContent = tbMatch[1];

            // 1. Array text objects: [(chunk) -12 (chunk)] TJ
            const tjArrayRegex = /\[(.*?)\]\s*TJ/g;
            let tjMatch: RegExpExecArray | null;
            let hasArrayMatch = false;

            while ((tjMatch = tjArrayRegex.exec(blockContent)) !== null) {
              hasArrayMatch = true;
              const inner = tjMatch[1];
              const parts = inner.match(/\((.*?)\)/g);
              if (parts) {
                const line = parts
                  .map((p) => p.slice(1, -1))
                  .map((p) => ResumeService.unescapePdfString(p))
                  .join("");
                if (line.trim().length > 0) {
                  extractedBlocks.push(line.trim());
                }
              }
            }

            // 2. Single text objects: (string) Tj or ' or "
            if (!hasArrayMatch) {
              const singleTjRegex = /\((.*?)\)\s*(?:Tj|'|")/g;
              let sMatch: RegExpExecArray | null;
              while ((sMatch = singleTjRegex.exec(blockContent)) !== null) {
                const line = ResumeService.unescapePdfString(sMatch[1]);
                if (line.trim().length > 0) {
                  extractedBlocks.push(line.trim());
                }
              }
            }
          }
        }
      }
    } catch (e: any) {
      console.warn("[ResumeService] Deterministic PDF stream extraction fallback:", e.message);
    }

    if (extractedBlocks.length > 5) {
      return extractedBlocks.join("\n");
    }

    // Fallback: Latin1 string stream matching
    try {
      const rawStr = rawBuffer.toString("latin1");
      const textMatches = rawStr.match(/\(([^\)]{2,})\)/g);
      if (textMatches && textMatches.length > 5) {
        return textMatches
          .map((m) => m.slice(1, -1))
          .map((s) => ResumeService.unescapePdfString(s))
          .filter((s) => s.trim().length > 0)
          .join(" ");
      }
    } catch {}

    // Final fallback: Printable ASCII
    return rawBuffer
      .toString("latin1")
      .replace(/[^\x20-\x7E\n\r\t]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  private static unescapePdfString(str: string): string {
    return str
      .replace(/\\n/g, "\n")
      .replace(/\\r/g, "\r")
      .replace(/\\t/g, "\t")
      .replace(/\\b/g, "\b")
      .replace(/\\f/g, "\f")
      .replace(/\\\(/g, "(")
      .replace(/\\\)/g, ")")
      .replace(/\\\\/g, "\\")
      .replace(/\\([0-7]{1,3})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)));
  }

  /**
   * Complete, evidence-grounded resume parser.
   * Extracts every project with deep technical attributes and missing information flags.
   */
  public static parseResumeText(rawText: string): ParsedResume {
    const rawLines = rawText.split(/\r?\n/).map((l) => l.trim());
    const lines = rawLines.filter(Boolean);

    const technologies: Set<string> = new Set();
    const claims: string[] = [];
    const metrics: string[] = [];

    const techDictionary = [
      "Python", "JavaScript", "TypeScript", "React", "Next.js", "Node.js", "Express",
      "FastAPI", "Django", "Flask", "Go", "Golang", "Java", "Spring Boot", "Rust", "C++", "C#",
      "PostgreSQL", "MySQL", "MongoDB", "Redis", "Elasticsearch", "Kafka", "RabbitMQ",
      "AWS", "GCP", "Azure", "Docker", "Kubernetes", "Terraform", "GraphQL", "REST", "gRPC",
      "PyTorch", "TensorFlow", "Keras", "Scikit-Learn", "XGBoost", "LightGBM", "CatBoost",
      "Pandas", "NumPy", "OpenCV", "HuggingFace", "Transformers", "BERT", "LLM", "RAG",
      "LangChain", "LlamaIndex", "Vector DB", "Chroma", "Pinecone", "Qdrant", "Weaviate", "Milvus",
      "Celery", "Airflow", "Spark", "Hadoop", "Flink", "Snowflake", "dbt", "SQLAlchemy", "Prisma"
    ];

    for (const tech of techDictionary) {
      const escaped = tech.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(`\\b${escaped}\\b`, "i");
      if (regex.test(rawText)) {
        technologies.add(tech);
      }
    }

    // Extract quantified metric statements (claims)
    const metricRegex = /(reduced|increased|improved|scaled|cut|saved|optimized|accelerated|handled|achieved|boosted|delivered)\s+[^.!?\n]*(?:\d+[%xXkKM]|\$\d+|\b\d+\s*(?:ms|seconds|min|users|rps|tps|queries)\b)[^.!?\n]*/gi;
    let match: RegExpExecArray | null;
    while ((match = metricRegex.exec(rawText)) !== null) {
      const statement = match[0].trim();
      if (statement.length > 15 && statement.length < 220) {
        metrics.push(statement);
        claims.push(statement);
      }
    }

    // Extract specific project or system claims
    const claimKeywords = ["built", "designed", "architected", "deployed", "implemented", "migrated", "engineered", "spearheaded", "authored"];
    for (const line of lines) {
      const lower = line.toLowerCase();
      if (claimKeywords.some((kw) => lower.includes(kw)) && line.length > 25 && line.length < 220) {
        if (!claims.includes(line)) {
          claims.push(line);
        }
      }
    }

    const experience: ParsedResume["experience"] = [];
    const education: ParsedResume["education"] = [];

    // Parse Sections
    let currentSection: "NONE" | "EXPERIENCE" | "PROJECTS" | "EDUCATION" = "NONE";
    const projectRawChunks: { header: string; lines: string[] }[] = [];

    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i].trim();
      if (!line) continue;
      const lower = line.toLowerCase();

      // Section Headings detection
      if (/^(experience|work history|employment history|work experience|professional experience)\b/i.test(lower)) {
        currentSection = "EXPERIENCE";
        continue;
      } else if (/^(projects|personal projects|technical projects|academic projects|key projects|selected projects)\b/i.test(lower)) {
        currentSection = "PROJECTS";
        continue;
      } else if (/^(education|academic background|qualifications)\b/i.test(lower)) {
        currentSection = "EDUCATION";
        continue;
      } else if (/^(skills|technical skills|technologies|certifications|awards|honors|publications|interests)\b/i.test(lower)) {
        currentSection = "NONE";
        continue;
      }

      if (currentSection === "PROJECTS") {
        const isBullet = /^[•\-\*–—\d+\.]\s*/.test(line);
        const isHeaderCandidate = !isBullet && line.length < 90 && !line.endsWith(".");

        if (isHeaderCandidate) {
          projectRawChunks.push({ header: line, lines: [] });
        } else if (projectRawChunks.length > 0) {
          projectRawChunks[projectRawChunks.length - 1].lines.push(line.replace(/^[•\-\*–—]\s*/, ""));
        } else {
          // If no explicit header yet, treat first line as header
          projectRawChunks.push({ header: line, lines: [] });
        }
      } else if (currentSection === "EXPERIENCE" && line.length > 10) {
        if (!line.startsWith("•") && !line.startsWith("-") && /developer|engineer|lead|architect|manager|intern|specialist|consultant|founder/i.test(line)) {
          const parts = line.split(/[|–-]/);
          experience.push({
            title: parts[0]?.trim() || line,
            company: parts[1]?.trim() || "Technology Company",
            duration: parts[2]?.trim() || "Recent",
            responsibilities: [],
            achievements: [],
          });
        } else if (experience.length > 0 && (line.startsWith("•") || line.startsWith("-") || line.startsWith("*"))) {
          const content = line.replace(/^[•\-*]\s*/, "");
          if (/\d+%|\d+x|\$\d+|\d+\s*(?:ms|users|rps)/i.test(content)) {
            experience[experience.length - 1].achievements.push(content);
          } else {
            experience[experience.length - 1].responsibilities.push(content);
          }
        }
      } else if (currentSection === "EDUCATION" && line.length > 5) {
        if (/bachelor|master|phd|b\.s|m\.s|degree|university|college|institute|polytechnic/i.test(line)) {
          education.push({
            institution: line,
            degree: /master|m\.s/i.test(line) ? "Master of Science" : /phd|doctor/i.test(line) ? "Doctor of Philosophy" : "Bachelor of Science",
            field: /computer|data|software|electrical|information|electronics/i.test(line) ? "Computer Science" : "Engineering",
            year: (line.match(/\b(20\d\d|19\d\d)\b/) || [""])[0],
          });
        }
      }
    }

    // Process Extracted Projects
    const projects: ExtractedProject[] = [];

    // Fallback if no project section was labeled explicitly, search for lines mentioning "project:" or "github.com/"
    if (projectRawChunks.length === 0) {
      for (const line of lines) {
        if (/^project:\s*(.+)/i.test(line)) {
          const pName = line.replace(/^project:\s*/i, "").trim();
          projectRawChunks.push({ header: pName, lines: [] });
        }
      }
    }

    for (let idx = 0; idx < projectRawChunks.length; idx++) {
      const chunk = projectRawChunks[idx];
      const headerParts = chunk.header.split(/[|–-]/);
      const title = headerParts[0]?.trim() || `Project ${idx + 1}`;
      const headerMeta = headerParts.slice(1).join(" - ").trim();

      const allProjectLines = [...chunk.lines];
      if (headerMeta) allProjectLines.unshift(headerMeta);
      const combinedText = [title, ...allProjectLines].join(" ");

      // Match URLs
      const ghMatch = combinedText.match(/https?:\/\/github\.com\/[a-zA-Z0-9_\-\.]+\/[a-zA-Z0-9_\-\.]+/i);
      const liveMatch = combinedText.match(/https?:\/\/(?!github\.com)[a-zA-Z0-9_\-\.]+\.[a-zA-Z]{2,}(?:\/[^\s]*)?/i);

      // Match Technologies specifically for this project
      const projTechs: string[] = [];
      for (const tech of techDictionary) {
        const escaped = tech.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const r = new RegExp(`\\b${escaped}\\b`, "i");
        if (r.test(combinedText)) {
          projTechs.push(tech);
        }
      }

      // Detect Algorithms & Models
      const algoKeywords = [
        "Random Forest", "XGBoost", "LightGBM", "CatBoost", "Logistic Regression", "Linear Regression",
        "Decision Tree", "SVM", "Support Vector Machine", "KNN", "K-Means", "DBSCAN", "PCA",
        "CNN", "Convolutional", "RNN", "LSTM", "GRU", "Transformer", "BERT", "GPT", "ResNet",
        "SMOTE", "Under-sampling", "Over-sampling", "Gradient Boosting", "Dijkstra", "A* Search",
        "Breadth-First", "Depth-First", "Dynamic Programming", "Paxos", "Raft", "MapReduce"
      ];
      const projAlgos: string[] = [];
      for (const algo of algoKeywords) {
        const escaped = algo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        if (new RegExp(`\\b${escaped}\\b`, "i").test(combinedText)) {
          projAlgos.push(algo);
        }
      }

      // Detect Datasets
      const datasetKeywords = [
        "Kaggle", "ImageNet", "MNIST", "CIFAR", "Credit Card Fraud Detection dataset",
        "MIMIC", "CoNLL", "SQuAD", "IMDb", "custom synthetic dataset", "SQL database dump",
        "production logs", "telemetry stream"
      ];
      const projDatasets: string[] = [];
      for (const ds of datasetKeywords) {
        if (new RegExp(ds, "i").test(combinedText)) {
          projDatasets.push(ds);
        }
      }

      // Detect Architecture
      let architecture = "";
      if (/microservices/i.test(combinedText)) architecture = "Microservices Architecture";
      else if (/event-driven|kafka|rabbitmq/i.test(combinedText)) architecture = "Event-Driven Stream Architecture";
      else if (/serverless|lambda/i.test(combinedText)) architecture = "Serverless Cloud Architecture";
      else if (/rag|retrieval-augmented/i.test(combinedText)) architecture = "Retrieval-Augmented Generation (RAG) Architecture";
      else if (/rest|graphql/i.test(combinedText)) architecture = "Client-Server API Architecture";

      // Detect Metrics
      const projMetrics: string[] = [];
      const mMatches = combinedText.match(/(?:reduced|increased|improved|scaled|achieved|accuracy of|f1-score of|latency of)\s+[^.!?,\n]*(?:\d+[%xXkKM]|\$\d+|\b\d+\s*(?:ms|seconds|users|rps)\b)[^.!?,\n]*/gi);
      if (mMatches) {
        projMetrics.push(...mMatches.map((m) => m.trim()));
      }

      // Detect Candidate Individual Contributions
      const projContributions: string[] = [];
      for (const l of allProjectLines) {
        if (/\b(built|designed|implemented|spearheaded|developed|engineered|optimized|authored|trained|evaluated|deployed)\b/i.test(l)) {
          projContributions.push(l);
        }
      }

      // Extract Problem Statement & Proposed Solution
      let problemStatement = "";
      let solutionApproach = "";
      for (const l of allProjectLines) {
        if (/(to address|to solve|aimed at|problem of|in response to|challenge of|struggled with)/i.test(l)) {
          problemStatement = l;
        } else if (/(developed|built|created|implemented|architected|trained|designed)/i.test(l) && !solutionApproach) {
          solutionApproach = l;
        }
      }

      // Identify Missing Information explicitly
      const missingInformation: string[] = [];
      if (projAlgos.length === 0 && (projTechs.includes("Python") || /machine learning|ai|model|data/i.test(combinedText))) {
        missingInformation.push("Specific machine learning models or algorithms evaluated were not documented in resume");
      }
      if (projDatasets.length === 0 && /model|dataset|trained|classification|detection/i.test(combinedText)) {
        missingInformation.push("Training dataset source, volume, and preprocessing strategy were not specified");
      }
      if (projMetrics.length === 0) {
        missingInformation.push("Quantitative baseline performance or evaluation metrics were omitted");
      }
      if (!architecture) {
        missingInformation.push("High-level system architecture and data storage paradigm were not specified");
      }
      if (projContributions.length === 0) {
        missingInformation.push("Individual contribution boundary versus team/pre-built library scope was not articulated");
      }
      if (!ghMatch && !liveMatch) {
        missingInformation.push("Public repository or live deployment link not provided in resume text");
      }

      const description = allProjectLines.length > 0 ? allProjectLines.join("\n") : headerMeta || "Project extracted from resume";

      projects.push({
        id: `proj_${idx + 1}_${Date.now()}`,
        name: title,
        description,
        problemStatement: problemStatement || undefined,
        solutionApproach: solutionApproach || undefined,
        technologies: projTechs,
        algorithms: projAlgos.length > 0 ? projAlgos : undefined,
        datasets: projDatasets.length > 0 ? projDatasets : undefined,
        architecture: architecture || undefined,
        candidateContribution: projContributions.length > 0 ? projContributions : undefined,
        metrics: projMetrics.length > 0 ? projMetrics : undefined,
        githubUrl: ghMatch ? ghMatch[0] : undefined,
        liveUrl: liveMatch ? liveMatch[0] : undefined,
        missingInformation: missingInformation.length > 0 ? missingInformation : undefined,
        rawSnippet: [chunk.header, ...chunk.lines].join("\n"),
      });
    }

    return {
      experience,
      education,
      projects,
      technologies: Array.from(technologies),
      skills: Array.from(technologies),
      claims: claims.slice(0, 20),
      metrics: metrics.slice(0, 15),
      rawText,
    };
  }
}
