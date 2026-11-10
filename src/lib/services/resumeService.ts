import type { ParsedResume, ExtractedProject } from "../../types/index.ts";
import zlib from "node:zlib";

export class ResumeService {
  /**
   * Sanitizes candidate resume text for PostgreSQL UTF-8 persistence and downstream AI models.
   * - Eliminates all null bytes (\u0000 / 0x00) which trigger Postgres Error 22021.
   * - Strips lone / dangling UTF-16 surrogate pairs.
   * - Removes non-printable C0 control characters while preserving \t (0x09) and \n (0x0A).
   * - Strips zero-width and bidirectional override characters that disrupt rendering or cause spoofing.
   * - Preserves all valid multilingual characters (Devanagari/Hindi, CJK, Cyrillic, Arabic, Greek, accented Latin).
   * - Preserves code syntax, currency ($ € ₹ £ ¥), math symbols, punctuation, and markdown formatting.
   * - Normalizes CRLF and excessive newlines.
   */
  public static sanitizeResumeText(value: string): string {
    if (!value || typeof value !== "string") {
      return "";
    }

    let text = value;

    // 1. Strip all null characters (0x00 / \u0000)
    text = text.replace(/\0/g, "");

    // 2. Normalize line endings (\r\n -> \n, lone \r -> \n)
    text = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

    // 3. Remove lone/dangling surrogate code points that violate UTF-8
    text = text.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "");

    // 4. Remove unprintable C0 control characters (except \t (0x09) and \n (0x0A))
    // 0x00-0x08, 0x0B (VT), 0x0C (FF), 0x0E-0x1F, 0x7F (DEL)
    text = text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, " ");

    // 5. Remove zero-width & bidirectional override characters
    text = text.replace(/[\u200B-\u200D\uFEFF\u202A-\u202E\u2066-\u2069]/g, "");

    // 6. Replace multiple horizontal whitespace with a single space
    text = text.replace(/[^\S\n]+/g, " ");

    // 7. Collapse more than two consecutive newlines into double newline
    text = text.replace(/\n{3,}/g, "\n\n");

    return text.trim();
  }

  /**
   * Deterministic, safe PDF text stream extractor using Node.js built-in zlib.
   * Handles FlateDecode compressed streams, BT...ET text blocks, Tj / TJ / ' / " operators,
   * unescapes PDF character sequences, decodes hex strings and UTF-16BE streams,
   * and guarantees output is sanitized of all 0x00 null bytes.
   */
  public static extractTextFromPdfBuffer(rawBuffer: Buffer): string {
    if (!rawBuffer || rawBuffer.length === 0) {
      return "";
    }

    const extractedBlocks: string[] = [];

    try {
      const rawStr = rawBuffer.toString("latin1");
      const streamRegex = /stream[\r\n]+([\s\S]*?)[\r\n]+endstream/g;
      let match: RegExpExecArray | null;

      while ((match = streamRegex.exec(rawStr)) !== null) {
        const streamData = match[1];
        let decompressed: string | null = null;

        // Try decompressing with zlib.inflateSync
        try {
          const buf = Buffer.from(streamData, "latin1");
          const inflated = zlib.inflateSync(buf);
          decompressed = inflated.toString("latin1");
        } catch {
          try {
            // Some PDFs use raw deflate without zlib header
            const buf = Buffer.from(streamData, "latin1");
            const inflated = zlib.inflateRawSync(buf);
            decompressed = inflated.toString("latin1");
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

            // Sequential text objects inside BT ... ET:
            // Matches both [(chunk) -12 (chunk)] TJ and (chunk) Tj / ' / "
            const textOpRegex = /\[([\s\S]*?)\]\s*TJ|((?:\((?:\\\(|\\\)|[^()]*)*\)|<[0-9a-fA-F\s]+>))\s*(?:Tj|'|")/g;
            let opMatch: RegExpExecArray | null;

            while ((opMatch = textOpRegex.exec(blockContent)) !== null) {
              if (opMatch[1]) {
                // Array TJ
                const line = ResumeService.decodeTjArray(opMatch[1]);
                if (line.trim().length > 0) {
                  extractedBlocks.push(line.trim());
                }
              } else if (opMatch[2]) {
                // Single Tj / ' / "
                const line = ResumeService.decodePdfToken(opMatch[2]);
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

    if (extractedBlocks.length > 0) {
      const combined = ResumeService.sanitizeResumeText(extractedBlocks.join("\n"));
      if (combined.length > 0) {
        return combined;
      }
    }

    // Fallback 1: Scan readable literal strings from buffer
    try {
      const rawStr = rawBuffer.toString("latin1");
      const textMatches = rawStr.match(/\((?:\\\(|\\\)|[^()]{2,})\)/g);
      if (textMatches && textMatches.length > 0) {
        const decoded = textMatches
          .map((m) => ResumeService.decodePdfToken(m))
          .filter((s) => s.trim().length > 1 && /[a-zA-Z0-9]/.test(s));
        if (decoded.length > 0) {
          return ResumeService.sanitizeResumeText(decoded.join(" "));
        }
      }
    } catch {}

    // Fallback 2: Printable text with ASCII/Unicode cleanup
    const fallbackText = rawBuffer
      .toString("latin1")
      .replace(/[^\x20-\x7E\n\r\t]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    return ResumeService.sanitizeResumeText(fallbackText);
  }

  /**
   * Decodes tokens inside a PDF TJ array [ (chunk1) -12 (chunk2) <0048> ]
   */
  private static decodeTjArray(inner: string): string {
    const parts: string[] = [];
    const tokenRegex = /\((?:\\\(|\\\)|[^()]*)*\)|<[0-9a-fA-F\s]+>/g;
    let match: RegExpExecArray | null;
    while ((match = tokenRegex.exec(inner)) !== null) {
      const rawToken = match[0];
      const decoded = ResumeService.decodePdfToken(rawToken);
      if (decoded) parts.push(decoded);
    }
    return parts.join("");
  }

  /**
   * Decodes an individual PDF token: literal string `(text)` or hex string `<48656C6C6F>`.
   */
  public static decodePdfToken(rawToken: string): string {
    if (!rawToken) return "";
    rawToken = rawToken.trim();

    // Hex string: <00480065006C006C006F>
    if (rawToken.startsWith("<") && rawToken.endsWith(">")) {
      const hex = rawToken.slice(1, -1).replace(/\s+/g, "");
      const cleanHex = hex.length % 2 !== 0 ? hex + "0" : hex;
      try {
        const buf = Buffer.from(cleanHex, "hex");
        // UTF-16BE with BOM
        if (buf.length >= 2 && buf[0] === 0xFE && buf[1] === 0xFF) {
          return buf.swap16().toString("utf16le", 2).replace(/\0/g, "");
        }
        // UTF-16BE without BOM (alternating null bytes)
        if (buf.length >= 4 && buf[0] === 0x00 && buf[2] === 0x00) {
          return buf.swap16().toString("utf16le").replace(/\0/g, "");
        }
        return buf.toString("latin1").replace(/\0/g, "");
      } catch {
        return "";
      }
    }

    // Literal string: (text)
    if (rawToken.startsWith("(") && rawToken.endsWith(")")) {
      const inner = rawToken.slice(1, -1);
      return ResumeService.unescapePdfString(inner);
    }

    return "";
  }

  /**
   * Unescapes PDF literal string escapes and handles UTF-16BE character sequences safely.
   * Guarantees that octal escapes such as \000 do NOT produce null bytes (\u0000).
   */
  public static unescapePdfString(str: string): string {
    if (!str) return "";
    let unescaped = str
      .replace(/\\n/g, "\n")
      .replace(/\\r/g, "\r")
      .replace(/\\t/g, "\t")
      .replace(/\\b/g, " ")
      .replace(/\\f/g, " ")
      .replace(/\\\(/g, "(")
      .replace(/\\\)/g, ")")
      .replace(/\\\\/g, "\\")
      .replace(/\\([0-7]{1,3})/g, (_, oct) => {
        const code = parseInt(oct, 8);
        return code === 0 ? "" : String.fromCharCode(code);
      });

    // Detect UTF-16BE with BOM
    if (unescaped.length >= 2 && unescaped.charCodeAt(0) === 0xFE && unescaped.charCodeAt(1) === 0xFF) {
      try {
        const buf = Buffer.from(unescaped, "latin1");
        return buf.swap16().toString("utf16le", 2).replace(/\0/g, "");
      } catch {}
    }

    // Detect UTF-16BE without BOM (alternating nulls)
    if (unescaped.length >= 4 && unescaped.charCodeAt(0) === 0 && unescaped.charCodeAt(2) === 0) {
      try {
        const buf = Buffer.from(unescaped, "latin1");
        return buf.swap16().toString("utf16le").replace(/\0/g, "");
      } catch {}
    }

    return unescaped.replace(/\0/g, "");
  }

  /**
   * Extracts readable text from DOCX buffer (OpenXML ZIP archive) using Node.js built-ins.
   * Parses word/document.xml without external dependencies and returns sanitized UTF-8 text.
   */
  public static extractTextFromDocxBuffer(rawBuffer: Buffer): string {
    if (!rawBuffer || rawBuffer.length < 30) {
      return "";
    }

    let xmlContent: string | null = null;

    try {
      // 1. Attempt scan of Local File Headers
      let offset = 0;
      while (offset + 30 <= rawBuffer.length) {
        if (rawBuffer.readUInt32LE(offset) === 0x04034b50) {
          const method = rawBuffer.readUInt16LE(offset + 8);
          const compressedSize = rawBuffer.readUInt32LE(offset + 18);
          const fnLen = rawBuffer.readUInt16LE(offset + 26);
          const extraLen = rawBuffer.readUInt16LE(offset + 28);
          const name = rawBuffer.toString("utf8", offset + 30, offset + 30 + fnLen);
          const dataStart = offset + 30 + fnLen + extraLen;

          if (name === "word/document.xml" && compressedSize > 0 && dataStart + compressedSize <= rawBuffer.length) {
            const rawData = rawBuffer.subarray(dataStart, dataStart + compressedSize);
            xmlContent = method === 8 ? zlib.inflateRawSync(rawData).toString("utf-8") : rawData.toString("utf-8");
            break;
          }

          if (compressedSize > 0) {
            offset = dataStart + compressedSize;
          } else {
            break; // Might be using streaming data descriptor, fall back to Central Directory
          }
        } else {
          break;
        }
      }

      // 2. Fallback: Parse Central Directory from EOCD
      if (!xmlContent) {
        for (let i = rawBuffer.length - 22; i >= 0 && i >= rawBuffer.length - 65557; i--) {
          if (rawBuffer.readUInt32LE(i) === 0x06054b50) {
            const cdOffset = rawBuffer.readUInt32LE(i + 16);
            const cdSize = rawBuffer.readUInt32LE(i + 12);
            let cur = cdOffset;
            const cdEnd = Math.min(rawBuffer.length, cdOffset + cdSize);

            while (cur + 46 <= cdEnd) {
              if (rawBuffer.readUInt32LE(cur) !== 0x02014b50) break;
              const method = rawBuffer.readUInt16LE(cur + 10);
              const compSize = rawBuffer.readUInt32LE(cur + 20);
              const fnLen = rawBuffer.readUInt16LE(cur + 28);
              const extraLen = rawBuffer.readUInt16LE(cur + 30);
              const commLen = rawBuffer.readUInt16LE(cur + 32);
              const locOffset = rawBuffer.readUInt32LE(cur + 42);
              const name = rawBuffer.toString("utf8", cur + 46, cur + 46 + fnLen);

              if (name === "word/document.xml" && locOffset + 30 <= rawBuffer.length) {
                const locFnLen = rawBuffer.readUInt16LE(locOffset + 26);
                const locExtraLen = rawBuffer.readUInt16LE(locOffset + 28);
                const dStart = locOffset + 30 + locFnLen + locExtraLen;
                if (dStart + compSize <= rawBuffer.length) {
                  const rawData = rawBuffer.subarray(dStart, dStart + compSize);
                  xmlContent = method === 8 ? zlib.inflateRawSync(rawData).toString("utf-8") : rawData.toString("utf-8");
                  break;
                }
              }
              cur += 46 + fnLen + extraLen + commLen;
            }
            break;
          }
        }
      }
    } catch (err: any) {
      console.warn("[ResumeService] DOCX zip extraction error:", err.message);
    }

    if (!xmlContent) {
      return "";
    }

    // Extract text from Word XML
    const paragraphs: string[] = [];
    const pRegex = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g;
    let pMatch: RegExpExecArray | null;

    while ((pMatch = pRegex.exec(xmlContent)) !== null) {
      const pContent = pMatch[1];
      const tRegex = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;
      let tMatch: RegExpExecArray | null;
      const pParts: string[] = [];

      while ((tMatch = tRegex.exec(pContent)) !== null) {
        let tText = tMatch[1]
          .replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&quot;/g, '"')
          .replace(/&apos;/g, "'")
          .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
          .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
        pParts.push(tText);
      }

      const pStr = pParts.join("").trim();
      if (pStr.length > 0) {
        paragraphs.push(pStr);
      }
    }

    // Fallback if no <w:p> matched
    if (paragraphs.length === 0) {
      const tRegex = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;
      let tMatch: RegExpExecArray | null;
      while ((tMatch = tRegex.exec(xmlContent)) !== null) {
        let tText = tMatch[1]
          .replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&quot;/g, '"')
          .replace(/&apos;/g, "'");
        if (tText.trim()) paragraphs.push(tText.trim());
      }
    }

    return ResumeService.sanitizeResumeText(paragraphs.join("\n"));
  }

  /**
   * Unified file extractor supporting PDF, DOCX, and TXT/MD/RTF.
   * Guarantees sanitized UTF-8 text output with zero null bytes.
   */
  public static extractTextFromFileBuffer(filename: string, rawBuffer: Buffer): string {
    const ext = (filename || "").toLowerCase();
    let text = "";

    if (ext.endsWith(".pdf")) {
      text = ResumeService.extractTextFromPdfBuffer(rawBuffer);
    } else if (ext.endsWith(".docx")) {
      text = ResumeService.extractTextFromDocxBuffer(rawBuffer);
    } else {
      // Plain text formats (.txt, .md, .rtf)
      text = rawBuffer.toString("utf-8");
    }

    return ResumeService.sanitizeResumeText(text);
  }

  /**
   * Complete, evidence-grounded resume parser.
   * Extracts every project with deep technical attributes and missing information flags.
   * All extracted text is sanitized to guarantee PostgreSQL UTF-8 compatibility.
   */
  public static parseResumeText(rawText: string): ParsedResume {
    const sanitizedRawText = ResumeService.sanitizeResumeText(rawText);
    const rawLines = sanitizedRawText.split(/\r?\n/).map((l) => l.trim());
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
      if (regex.test(sanitizedRawText)) {
        technologies.add(tech);
      }
    }

    // Extract quantified metric statements (claims)
    const metricRegex = /(reduced|increased|improved|scaled|cut|saved|optimized|accelerated|handled|achieved|boosted|delivered)\s+[^.!?\n]*(?:\d+[%xXkKM]|\$\d+|\b\d+\s*(?:ms|seconds|min|users|rps|tps|queries)\b)[^.!?\n]*/gi;
    let match: RegExpExecArray | null;
    while ((match = metricRegex.exec(sanitizedRawText)) !== null) {
      const statement = ResumeService.sanitizeResumeText(match[0]);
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
        const cleanClaim = ResumeService.sanitizeResumeText(line);
        if (!claims.includes(cleanClaim)) {
          claims.push(cleanClaim);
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
        name: ResumeService.sanitizeResumeText(title),
        description: ResumeService.sanitizeResumeText(description),
        problemStatement: problemStatement ? ResumeService.sanitizeResumeText(problemStatement) : undefined,
        solutionApproach: solutionApproach ? ResumeService.sanitizeResumeText(solutionApproach) : undefined,
        technologies: projTechs.map((t) => ResumeService.sanitizeResumeText(t)),
        algorithms: projAlgos.length > 0 ? projAlgos.map((a) => ResumeService.sanitizeResumeText(a)) : undefined,
        datasets: projDatasets.length > 0 ? projDatasets.map((d) => ResumeService.sanitizeResumeText(d)) : undefined,
        architecture: architecture ? ResumeService.sanitizeResumeText(architecture) : undefined,
        candidateContribution: projContributions.length > 0 ? projContributions.map((c) => ResumeService.sanitizeResumeText(c)) : undefined,
        metrics: projMetrics.length > 0 ? projMetrics.map((m) => ResumeService.sanitizeResumeText(m)) : undefined,
        githubUrl: ghMatch ? ResumeService.sanitizeResumeText(ghMatch[0]) : undefined,
        liveUrl: liveMatch ? ResumeService.sanitizeResumeText(liveMatch[0]) : undefined,
        missingInformation: missingInformation.length > 0 ? missingInformation.map((m) => ResumeService.sanitizeResumeText(m)) : undefined,
        rawSnippet: ResumeService.sanitizeResumeText([chunk.header, ...chunk.lines].join("\n")),
      });
    }

    return {
      experience,
      education,
      projects,
      technologies: Array.from(technologies),
      skills: Array.from(technologies),
      claims: claims.slice(0, 20).map((c) => ResumeService.sanitizeResumeText(c)),
      metrics: metrics.slice(0, 15).map((m) => ResumeService.sanitizeResumeText(m)),
      rawText: sanitizedRawText,
    };
  }
}
