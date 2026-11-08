/**
 * CodeSimilarityService — Evidence-Based Code Plagiarism & Boilerplate Detection Engine
 *
 * Implements structural tokenization, comment stripping, and n-gram Jaccard similarity.
 * Evaluates whether submitted code represents authentic candidate logic vs an exact copy of
 * known reference solutions, tutorial boilerplate, or LLM-generated code templates.
 */

export interface SimilarityResult {
  similarityScore: number; // 0 to 100
  isHighlySimilar: boolean; // >= 85%
  matchedPatterns: string[];
  explanation: string;
}

export class CodeSimilarityService {
  /**
   * Normalizes source code by stripping comments, strings, and collapsing identifiers
   * to extract the underlying algorithmic control-flow structure.
   */
  public static normalizeStructure(code: string): string {
    if (!code) return "";

    return code
      // Remove multi-line comments
      .replace(/\/\*[\s\S]*?\*\//g, " ")
      // Remove single-line comments
      .replace(/\/\/.*$/gm, " ")
      .replace(/#.*$/gm, " ")
      // Normalize string literals to "STR"
      .replace(/"(?:[^"\\]|\\.)*"/g, '"STR"')
      .replace(/'(?:[^'\\]|\\.)*'/g, "'STR'")
      .replace(/`(?:[^`\\]|\\.)*`/g, "`STR`")
      // Normalize numeric literals to "NUM"
      .replace(/\b\d+(?:\.\d+)?\b/g, "NUM")
      // Normalize common variable declarations
      .replace(/\b(let|const|var|val|auto)\b/g, "VAR")
      // Collapse whitespace
      .replace(/\s+/g, " ")
      .trim();
  }

  /**
   * Generates character / token n-grams for Jaccard similarity.
   */
  private static generateNGrams(text: string, n: number = 4): Set<string> {
    const ngrams = new Set<string>();
    if (text.length < n) {
      if (text.length > 0) ngrams.add(text);
      return ngrams;
    }
    for (let i = 0; i <= text.length - n; i++) {
      ngrams.add(text.slice(i, i + n));
    }
    return ngrams;
  }

  /**
   * Calculates structural Jaccard similarity between candidate code and a reference/benchmark solution.
   */
  public static calculateSimilarity(candidateCode: string, referenceCode: string): SimilarityResult {
    const normA = this.normalizeStructure(candidateCode);
    const normB = this.normalizeStructure(referenceCode);

    if (!normA || !normB) {
      return {
        similarityScore: 0,
        isHighlySimilar: false,
        matchedPatterns: [],
        explanation: "Insufficient code structure to compute comparative similarity.",
      };
    }

    const ngramsA = this.generateNGrams(normA, 5);
    const ngramsB = this.generateNGrams(normB, 5);

    let intersectionSize = 0;
    for (const gram of ngramsA) {
      if (ngramsB.has(gram)) {
        intersectionSize++;
      }
    }

    const unionSize = ngramsA.size + ngramsB.size - intersectionSize;
    const jaccardRatio = unionSize > 0 ? intersectionSize / unionSize : 0;
    const similarityScore = Math.round(jaccardRatio * 100);

    const isHighlySimilar = similarityScore >= 85;
    const matchedPatterns: string[] = [];

    if (similarityScore >= 85) {
      matchedPatterns.push("Near-identical control-flow and loop nesting structure");
    } else if (similarityScore >= 65) {
      matchedPatterns.push("Substantial overlap in conditional logic and helper functions");
    }

    const explanation = isHighlySimilar
      ? `Candidate code displays ${similarityScore}% structural alignment with reference implementation. Recommend verbal code defense.`
      : `Candidate code displays ${similarityScore}% structural similarity. Custom implementation variations detected.`;

    return {
      similarityScore,
      isHighlySimilar,
      matchedPatterns,
      explanation,
    };
  }

  /**
   * Compares candidate code against an array of known benchmark solutions.
   */
  public static compareAgainstBenchmarks(
    candidateCode: string,
    benchmarks: string[]
  ): SimilarityResult {
    if (!benchmarks || benchmarks.length === 0) {
      return {
        similarityScore: 0,
        isHighlySimilar: false,
        matchedPatterns: [],
        explanation: "No reference benchmarks configured for this challenge.",
      };
    }

    let maxResult: SimilarityResult = {
      similarityScore: 0,
      isHighlySimilar: false,
      matchedPatterns: [],
      explanation: "No significant similarity detected against benchmarks.",
    };

    for (const benchmark of benchmarks) {
      const res = this.calculateSimilarity(candidateCode, benchmark);
      if (res.similarityScore > maxResult.similarityScore) {
        maxResult = res;
      }
    }

    return maxResult;
  }
}
