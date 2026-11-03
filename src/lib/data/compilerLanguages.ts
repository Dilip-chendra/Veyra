export interface CodeSample {
  id: string;
  title: string;
  description: string;
  code: string;
  defaultStdin?: string;
  expectedOutput?: string;
  timeComplexity?: string;
  spaceComplexity?: string;
}

export interface CompilerLanguageConfig {
  id: "java" | "c" | "python" | "javascript" | "cpp";
  name: string;
  slug: string;
  route: string;
  monacoLanguage: string;
  compilerEngine: string;
  runtimeVersion: string;
  h1Title: string;
  metaTitle: string;
  metaDescription: string;
  primaryKeywords: string[];
  starterCode: string;
  defaultStdin?: string;
  overview: string;
  gettingStartedSteps: { step: number; title: string; desc: string }[];
  samples: CodeSample[];
  commonMistakes: { mistake: string; explanation: string; fix: string }[];
  interviewTips: string[];
  relatedInterviewGuideUrl?: string;
  relatedInterviewGuideTitle?: string;
}

export const COMPILER_LANGUAGES: Record<string, CompilerLanguageConfig> = {
  java: {
    id: "java",
    name: "Java",
    slug: "online-java-compiler",
    route: "/tools/online-java-compiler",
    monacoLanguage: "java",
    compilerEngine: "Wandbox / Piston Isolated Runner",
    runtimeVersion: "OpenJDK 22 (Java 22.0.2) + javac",
    h1Title: "Online Java Compiler — Write, Compile & Run Java Online",
    metaTitle: "Online Java Compiler – Write and Run Java Code | Veyrai",
    metaDescription:
      "Write, compile and run Java code online with Veyrai. Try Java examples in your browser using an interactive coding editor with standard input support.",
    primaryKeywords: [
      "online Java compiler",
      "Java compiler",
      "run Java online",
      "Java code runner",
      "Java IDE online",
      "Java 22 compiler",
    ],
    starterCode: `public class Main {
    public static void main(String[] args) {
        System.out.println("Hello, Veyrai!");
    }
}`,
    defaultStdin: "",
    overview:
      "Veyrai's Online Java Compiler runs on an isolated OpenJDK 22 cloud environment. It gives engineers and students an instant, zero-setup browser IDE to write Java code, experiment with algorithms, parse standard input with Scanner or BufferedReader, and verify object-oriented design patterns without configuring local JDKs or CLASSPATH variables.",
    gettingStartedSteps: [
      {
        step: 1,
        title: "Keep the Main Class",
        desc: "Java requires a main entry point. In our cloud sandbox, define your entry class as 'public class Main' containing 'public static void main(String[] args)'.",
      },
      {
        step: 2,
        title: "Provide Standard Input (Optional)",
        desc: "If your code reads from System.in using Scanner or BufferedReader, click 'Standard Input (stdin)' to supply inputs separated by spaces or newlines before clicking Run.",
      },
      {
        step: 3,
        title: "Click Run Code",
        desc: "The cloud sandbox compiles your code with javac and executes bytecode in an isolated container. Real stdout, runtime latency, and exit codes appear in the console below.",
      },
      {
        step: 4,
        title: "Practice in AI Technical Mock Interviews",
        desc: "Once your solution works, take it to Veyrai's AI Interviewer to explain your time/space complexity and defend your architectural choices out loud.",
      },
    ],
    samples: [
      {
        id: "scanner-input",
        title: "1. Standard Input & Scanner Parsing",
        description: "Read integers and strings dynamically from stdin using java.util.Scanner.",
        defaultStdin: "Alice 24",
        code: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner scanner = new Scanner(System.in);
        if (scanner.hasNext()) {
            String name = scanner.next();
            int age = scanner.hasNextInt() ? scanner.nextInt() : 0;
            System.out.println("Candidate Name: " + name);
            System.out.println("Candidate Age:  " + age);
            System.out.println("Eligibility:    " + (age >= 18 ? "Eligible" : "Minor"));
        } else {
            System.out.println("Please provide stdin inputs in the input drawer.");
        }
    }
}`,
        timeComplexity: "O(1)",
        spaceComplexity: "O(1)",
      },
      {
        id: "two-sum-hashmap",
        title: "2. Two Sum Problem (HashMap Optimization)",
        description: "Find two numbers in an array that sum to a target value in O(N) linear time using java.util.HashMap.",
        defaultStdin: "",
        code: `import java.util.HashMap;
import java.util.Map;
import java.util.Arrays;

public class Main {
    public static int[] twoSum(int[] nums, int target) {
        Map<Integer, Integer> numMap = new HashMap<>();
        for (int i = 0; i < nums.length; i++) {
            int complement = target - nums[i];
            if (numMap.containsKey(complement)) {
                return new int[] { numMap.get(complement), i };
            }
            numMap.put(nums[i], i);
        }
        return new int[] {};
    }

    public static void main(String[] args) {
        int[] nums = { 2, 7, 11, 15 };
        int target = 9;
        int[] result = twoSum(nums, target);
        System.out.println("Array:  " + Arrays.toString(nums));
        System.out.println("Target: " + target);
        System.out.println("Indices Found: " + Arrays.toString(result));
    }
}`,
        timeComplexity: "O(N)",
        spaceComplexity: "O(N)",
      },
      {
        id: "binary-search",
        title: "3. Iterative Binary Search",
        description: "Classic logarithmic search over a sorted array with overflow-safe midpoint calculation.",
        defaultStdin: "",
        code: `public class Main {
    public static int binarySearch(int[] arr, int target) {
        int left = 0;
        int right = arr.length - 1;

        while (left <= right) {
            // Prevent integer overflow: left + (right - left) / 2
            int mid = left + (right - left) / 2;

            if (arr[mid] == target) {
                return mid;
            }
            if (arr[mid] < target) {
                left = mid + 1;
            } else {
                right = mid - 1;
            }
        }
        return -1;
    }

    public static void main(String[] args) {
        int[] sortedData = { 3, 9, 14, 19, 27, 33, 42, 51, 68 };
        int target = 33;
        int index = binarySearch(sortedData, target);
        System.out.println("Target: " + target + " found at index: " + index);
    }
}`,
        timeComplexity: "O(log N)",
        spaceComplexity: "O(1)",
      },
    ],
    commonMistakes: [
      {
        mistake: "Class Name Mismatch ('class Main' vs another name)",
        explanation: "Java compilers enforce file/class naming conventions. In our online sandbox, your public class must be named 'Main' to match the execution runner.",
        fix: "Rename your class to 'public class Main' with the standard static main method signature.",
      },
      {
        mistake: "Integer Overflow in Midpoint Calculation ('(low + high) / 2')",
        explanation: "If low + high exceeds Integer.MAX_VALUE (2,147,483,647), the sum rolls over into negative values, causing an ArrayIndexOutOfBoundsException.",
        fix: "Always write midpoint calculations as 'int mid = low + (high - low) / 2;'.",
      },
      {
        mistake: "Comparing Objects with '==' instead of '.equals()'",
        explanation: "Using '==' on Java Objects (such as Strings or custom objects) compares reference equality (memory addresses) rather than content equality.",
        fix: "Use 'str1.equals(str2)' for value comparison, or 'Objects.equals(a, b)' to safely guard against NullPointerException.",
      },
    ],
    interviewTips: [
      "Understand the difference between primitives (int, double, boolean) and wrapper objects (Integer, Double, Boolean), including autoboxing overhead.",
      "Be prepared to explain when to use ArrayList vs LinkedList, HashMap vs TreeMap, and how HashMap resolves hash collisions via linked lists and red-black trees.",
      "Understand Java memory management: the heap vs the stack, Garbage Collection algorithms (G1, ZGC), and what constitutes a memory leak in Java.",
    ],
    relatedInterviewGuideUrl: "/blog/java-interview-questions",
    relatedInterviewGuideTitle: "Top 25 Java Interview Questions & Answers",
  },

  c: {
    id: "c",
    name: "C",
    slug: "online-c-compiler",
    route: "/tools/online-c-compiler",
    monacoLanguage: "c",
    compilerEngine: "Wandbox / Piston Isolated Runner",
    runtimeVersion: "GCC 13.2.0 (C17 Standard)",
    h1Title: "Online C Compiler — Write, Compile & Run C Code Online",
    metaTitle: "Online C Compiler – Write and Run C Code | Veyrai",
    metaDescription:
      "Write, compile and run C code online with Veyrai. Fast isolated GCC sandbox supporting standard input, pointers, algorithms and test execution.",
    primaryKeywords: [
      "online C compiler",
      "C compiler",
      "run C code online",
      "GCC C compiler online",
      "C programming sandbox",
      "C online editor",
    ],
    starterCode: `#include <stdio.h>

int main() {
    printf("Hello, Veyrai!\\n");
    return 0;
}`,
    defaultStdin: "",
    overview:
      "Veyrai's Online C Compiler is powered by GCC 13.2.0 under the modern C17 standard. It provides an ultra-low-latency, zero-configuration compiler sandbox for learning C fundamentals, testing pointer arithmetic, debugging memory allocations with malloc and free, and solving low-level systems programming interview problems.",
    gettingStartedSteps: [
      {
        step: 1,
        title: "Include Standard Headers",
        desc: "Always start your code with standard library includes such as '#include <stdio.h>' for printing and '#include <stdlib.h>' for dynamic memory.",
      },
      {
        step: 2,
        title: "Define main() Returning an Integer",
        desc: "C programs require 'int main()'. Returning 0 signals successful execution to the operating system; non-zero values signal errors.",
      },
      {
        step: 3,
        title: "Standard Input with scanf()",
        desc: "When reading inputs with scanf(), pass the memory address of the target variable using the address-of operator '&' (e.g., scanf(\"%d\", &val)).",
      },
      {
        step: 4,
        title: "Inspect Compiler Output & Warnings",
        desc: "Click 'Run Code'. GCC compiles with strict diagnostic output. Any warnings or syntax errors are printed with line numbers in the output console.",
      },
    ],
    samples: [
      {
        id: "formatted-input",
        title: "1. Formatted Standard Input & Arithmetic",
        description: "Prompt and read multiple integers from stdin, computing sum and average.",
        defaultStdin: "25 75",
        code: `#include <stdio.h>

int main() {
    int num1, num2;
    printf("Reading two integers from stdin...\\n");
    if (scanf("%d %d", &num1, &num2) == 2) {
        int sum = num1 + num2;
        float avg = (float)sum / 2.0;
        printf("Number 1: %d\\n", num1);
        printf("Number 2: %d\\n", num2);
        printf("Sum:      %d\\n", sum);
        printf("Average:  %.2f\\n", avg);
    } else {
        printf("Error: Could not read 2 integers. Provide input in the stdin drawer.\\n");
    }
    return 0;
}`,
        timeComplexity: "O(1)",
        spaceComplexity: "O(1)",
      },
      {
        id: "pointer-array-reverse",
        title: "2. In-Place Array Reversal Using Pointers",
        description: "Reverse an integer array in-place using two pointer offsets without allocating secondary memory.",
        defaultStdin: "",
        code: `#include <stdio.h>

void reverseArray(int *arr, int size) {
    int *left = arr;
    int *right = arr + size - 1;
    while (left < right) {
        int temp = *left;
        *left = *right;
        *right = temp;
        left++;
        right--;
    }
}

int main() {
    int arr[] = { 10, 20, 30, 40, 50, 60 };
    int size = sizeof(arr) / sizeof(arr[0]);

    printf("Original: ");
    for (int i = 0; i < size; i++) printf("%d ", arr[i]);
    printf("\\n");

    reverseArray(arr, size);

    printf("Reversed: ");
    for (int i = 0; i < size; i++) printf("%d ", arr[i]);
    printf("\\n");
    return 0;
}`,
        timeComplexity: "O(N)",
        spaceComplexity: "O(1)",
      },
      {
        id: "dynamic-memory",
        title: "3. Dynamic Memory Allocation (malloc & free)",
        description: "Allocate heap memory dynamically with malloc, check for NULL allocation, populate, and safely free.",
        defaultStdin: "",
        code: `#include <stdio.h>
#include <stdlib.h>

int main() {
    int n = 5;
    int *heapArr = (int *)malloc(n * sizeof(int));

    if (heapArr == NULL) {
        fprintf(stderr, "Memory allocation failed!\\n");
        return 1;
    }

    for (int i = 0; i < n; i++) {
        heapArr[i] = (i + 1) * 100;
    }

    printf("Allocated Heap Array: ");
    for (int i = 0; i < n; i++) {
        printf("%d ", heapArr[i]);
    }
    printf("\\n");

    // Clean up heap allocation to prevent memory leaks
    free(heapArr);
    heapArr = NULL;
    printf("Memory successfully freed.\\n");
    return 0;
}`,
        timeComplexity: "O(N)",
        spaceComplexity: "O(N)",
      },
    ],
    commonMistakes: [
      {
        mistake: "Missing '&' in scanf() Arguments",
        explanation: "Passing a value instead of a pointer address to scanf() writes input data to arbitrary memory addresses, causing a segmentation fault.",
        fix: "Write 'scanf(\"%d\", &variable)' for primitives. Arrays and strings already decay to pointers.",
      },
      {
        mistake: "Buffer Overflow with gets() or unbounded strings",
        explanation: "Reading strings without bounds checks (e.g. gets or '%s' in scanf) overwrites adjacent stack memory, creating severe security vulnerabilities.",
        fix: "Use 'fgets(buffer, sizeof(buffer), stdin)' or '%19s' specifiers with scanf.",
      },
      {
        mistake: "Dangling Pointers and Forgetting free()",
        explanation: "Failing to free heap memory causes leaks; referencing memory after free() causes undefined behavior.",
        fix: "Always call free(ptr) when done and immediately set ptr = NULL.",
      },
    ],
    interviewTips: [
      "Be prepared to draw stack vs heap memory diagrams showing pointer references, stack frames, and function call conventions.",
      "Understand pointer arithmetic: incrementing a pointer advances it by sizeof(*ptr) bytes, not necessarily 1 byte.",
      "Understand struct alignment and padding: how the compiler pads struct members to adhere to CPU word alignment boundaries.",
    ],
    relatedInterviewGuideUrl: "/coding",
    relatedInterviewGuideTitle: "Veyrai Live Coding Arena",
  },

  python: {
    id: "python",
    name: "Python",
    slug: "online-python-compiler",
    route: "/tools/online-python-compiler",
    monacoLanguage: "python",
    compilerEngine: "Wandbox / Piston Isolated Runner",
    runtimeVersion: "CPython 3.10.15",
    h1Title: "Online Python Compiler — Write & Run Python 3 Online",
    metaTitle: "Online Python Compiler – Write and Run Python Code | Veyrai",
    metaDescription:
      "Write, compile and run Python code online with Veyrai. Run Python 3 programs, data structures, and algorithmic problems in your browser.",
    primaryKeywords: [
      "Python compiler",
      "online Python compiler",
      "run Python online",
      "Python 3 online compiler",
      "Python coding arena",
      "interactive Python interpreter",
    ],
    starterCode: `print("Hello, Veyrai!")`,
    defaultStdin: "",
    overview:
      "Veyrai's Online Python Compiler executes CPython 3.10 inside a high-performance sandboxed cloud container. Perfect for practicing LeetCode problems, testing Pythonic idioms (list comprehensions, generators, collections), processing standard input with sys.stdin or input(), and preparing for Python engineering interviews.",
    gettingStartedSteps: [
      {
        step: 1,
        title: "Clean Indentation",
        desc: "Python uses indentation (4 spaces) rather than braces to define code blocks. The Monaco editor automatically formats your indentation as you type.",
      },
      {
        step: 2,
        title: "Interactive Input Support",
        desc: "Use Python's built-in input() function. Supply your input line by line inside the Standard Input (stdin) panel before executing.",
      },
      {
        step: 3,
        title: "Built-In Standard Library",
        desc: "Import any standard library module: collections, itertools, heapq, math, bisect, json, and re are immediately available with zero installation.",
      },
      {
        step: 4,
        title: "Complexity Feedback",
        desc: "Veyrai's complexity analyzer automatically scans your code for nested iterations, recursion depth, and auxiliary data structures to estimate Big-O complexity.",
      },
    ],
    samples: [
      {
        id: "interactive-greeting",
        title: "1. Interactive Input & Dictionary Operations",
        description: "Read input from stdin and format it using Python 3 f-strings and dictionaries.",
        defaultStdin: "Bangalore",
        code: `def analyze_city(city_name):
    tech_hubs = {
        "Bangalore": "Silicon Valley of India",
        "Hyderabad": "Cyberabad & High-Tech Core",
        "Pune": "Automotive & Engineering Hub",
        "Delhi-NCR": "Consumer Tech & Unicorns",
    }
    info = tech_hubs.get(city_name, "Emerging Engineering Hub")
    return f"City: {city_name} -> {info}"

user_city = input().strip()
print(analyze_city(user_city))`,
        timeComplexity: "O(1)",
        spaceComplexity: "O(1)",
      },
      {
        id: "palindrome-two-pointers",
        title: "2. Valid Palindrome (Two-Pointer Technique)",
        description: "Check if a string is a palindrome considering alphanumeric characters only in O(N) time and O(1) space.",
        defaultStdin: "",
        code: `def is_palindrome(s: str) -> bool:
    left, right = 0, len(s) - 1
    
    while left < right:
        while left < right and not s[left].isalnum():
            left += 1
        while left < right and not s[right].isalnum():
            right -= 1
            
        if s[left].lower() != s[right].lower():
            return False
            
        left += 1
        right -= 1
        
    return True

test_cases = [
    "A man, a plan, a canal: Panama",
    "race a car",
    "Was it a car or a cat I saw?",
]

for tc in test_cases:
    print(f"'{tc}' -> Palindrome: {is_palindrome(tc)}")`,
        timeComplexity: "O(N)",
        spaceComplexity: "O(1)",
      },
      {
        id: "merge-intervals",
        title: "3. Merge Overlapping Intervals (Sorting)",
        description: "Sort and merge overlapping intervals—one of the most frequent FAANG interview algorithmic challenges.",
        defaultStdin: "",
        code: `def merge_intervals(intervals):
    if not intervals:
        return []
        
    # Sort by start interval time
    intervals.sort(key=lambda x: x[0])
    merged = [intervals[0]]
    
    for current in intervals[1:]:
        prev = merged[-1]
        if current[0] <= prev[1]:
            # Overlapping: merge by updating the end time
            prev[1] = max(prev[1], current[1])
        else:
            merged.append(current)
            
    return merged

intervals = [[1, 3], [2, 6], [8, 10], [15, 18]]
print("Original Intervals:", intervals)
print("Merged Intervals:  ", merge_intervals(intervals))`,
        timeComplexity: "O(N log N)",
        spaceComplexity: "O(N)",
      },
    ],
    commonMistakes: [
      {
        mistake: "Mutable Default Arguments ('def func(data=[])')",
        explanation: "Default parameter values are evaluated once when the function is defined, not on every call. Modifying a mutable default list persists changes across calls.",
        fix: "Use 'def func(data=None): if data is None: data = []'.",
      },
      {
        mistake: "Modifying a List While Iterating Over It",
        explanation: "Removing or adding items while iterating directly over a list shifts indices, causing elements to be skipped or loops to behave unpredictably.",
        fix: "Iterate over a shallow copy 'for item in data[:]:' or use list comprehensions.",
      },
      {
        mistake: "Using '==' for Identity Instead of 'is'",
        explanation: "'==' checks value equality, whereas 'is' checks object identity (memory location).",
        fix: "Use 'is' only for singletons like 'if var is None:' and '==' for data value comparisons.",
      },
    ],
    interviewTips: [
      "Master the collections module: Counter for frequency maps, defaultdict for grouping, and deque for O(1) double-ended queues.",
      "Understand Python's Global Interpreter Lock (GIL) and its implications for multi-threading vs multi-processing.",
      "Know time complexities of built-in operations: 'item in my_list' is O(N), but 'item in my_set' is O(1) average time.",
    ],
    relatedInterviewGuideUrl: "/blog/python-interview-questions",
    relatedInterviewGuideTitle: "Top 25 Python Interview Questions & Answers",
  },

  javascript: {
    id: "javascript",
    name: "JavaScript",
    slug: "online-javascript-compiler",
    route: "/tools/online-javascript-compiler",
    monacoLanguage: "javascript",
    compilerEngine: "Wandbox / Piston Isolated Runner",
    runtimeVersion: "Node.js 20.17.0 (V8 Engine)",
    h1Title: "Online JavaScript Compiler — Run JS Code in Browser",
    metaTitle: "Online JavaScript Compiler – Run JS Code Online | Veyrai",
    metaDescription:
      "Write, test and run JavaScript code online with Veyrai. Execute modern ES2023 JS, functions, algorithms and promises in an isolated Node sandbox.",
    primaryKeywords: [
      "JS compiler",
      "online JavaScript compiler",
      "run JS code online",
      "JavaScript online editor",
      "Node.js online sandbox",
      "JavaScript code runner",
    ],
    starterCode: `console.log("Hello, Veyrai!");`,
    defaultStdin: "",
    overview:
      "Veyrai's Online JavaScript Compiler runs on Node.js 20 (LTS) powered by Google's V8 engine. It supports modern ECMAScript features including async/await, optional chaining, nullish coalescing, arrow functions, and destructuring. Write algorithmic solutions, inspect console outputs, and practice frontend/backend JavaScript interview questions.",
    gettingStartedSteps: [
      {
        step: 1,
        title: "Modern ECMAScript Support",
        desc: "You can freely use modern syntax (const/let, arrow functions, template literals, Map, Set, Promises). Node.js 20 executes standard server-side JS.",
      },
      {
        step: 2,
        title: "Print Output with console.log()",
        desc: "Use console.log(), console.info(), or console.error(). All output streams are captured and displayed in the Execution Console below.",
      },
      {
        step: 3,
        title: "Asynchronous Execution",
        desc: "Our runner supports top-level async functions and Promises. The sandbox waits for event loop completion before returning output.",
      },
      {
        step: 4,
        title: "Defend Your Code in AI Interviews",
        desc: "Prepare for frontend engineering interviews: transition from testing JavaScript algorithms here to explaining event loop mechanics in a live AI mock interview.",
      },
    ],
    samples: [
      {
        id: "functional-pipeline",
        title: "1. Data Transformation with Map, Filter & Reduce",
        description: "Transform and aggregate an array of candidate records using functional JavaScript idioms.",
        defaultStdin: "",
        code: `const candidates = [
  { name: "Aarav", role: "Backend Engineer", score: 92, verified: true },
  { name: "Priya", role: "Frontend Developer", score: 88, verified: true },
  { name: "Rohan", role: "Data Scientist", score: 74, verified: false },
  { name: "Ananya", role: "AI Engineer", score: 96, verified: true },
];

// Pipeline: Filter verified, map names & scores, calculate average
const topPerformers = candidates
  .filter(c => c.verified && c.score >= 85)
  .map(c => ({ candidate: c.name, score: c.score }));

const avgScore = topPerformers.reduce((acc, curr) => acc + curr.score, 0) / topPerformers.length;

console.log("Top Performers:", topPerformers);
console.log("Average Score:", avgScore.toFixed(2));`,
        timeComplexity: "O(N)",
        spaceComplexity: "O(N)",
      },
      {
        id: "deep-flatten",
        title: "2. Deep Flatten Nested Arrays (Recursion vs Iteration)",
        description: "Implement array flattening across arbitrary nesting depths without using Array.prototype.flat().",
        defaultStdin: "",
        code: `function flattenArray(arr) {
  const result = [];
  
  function helper(subArr) {
    for (const item of subArr) {
      if (Array.isArray(item)) {
        helper(item);
      } else {
        result.push(item);
      }
    }
  }
  
  helper(arr);
  return result;
}

const deeplyNested = [1, [2, [3, 4], 5], [6, [7, [8, [9]]]]];
console.log("Original Array:", JSON.stringify(deeplyNested));
console.log("Flattened Result:", flattenArray(deeplyNested));`,
        timeComplexity: "O(N)",
        spaceComplexity: "O(D) where D is depth",
      },
      {
        id: "promise-concurrency",
        title: "3. Asynchronous Concurrency with Promise.all()",
        description: "Simulate concurrent API requests with latency, demonstrating promise resolution order.",
        defaultStdin: "",
        code: `async function fetchServiceHealth(serviceName, delayMs) {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve({ service: serviceName, latencyMs: delayMs, status: "HEALTHY" });
    }, delayMs);
  });
}

async function runHealthCheck() {
  console.log("Initiating microservice health checks...");
  const start = Date.now();
  
  const results = await Promise.all([
    fetchServiceHealth("AuthService", 120),
    fetchServiceHealth("PaymentGateway", 80),
    fetchServiceHealth("CodeSandbox", 150),
  ]);
  
  console.log("All services responded in", Date.now() - start, "ms");
  console.table(results);
}

runHealthCheck();`,
        timeComplexity: "O(1) async",
        spaceComplexity: "O(1)",
      },
    ],
    commonMistakes: [
      {
        mistake: "Loose Equality ('==') vs Strict Equality ('===')",
        explanation: "Loose equality coerces types implicitly (e.g. '0 == false' is true, 'null == undefined' is true), causing subtle logic bugs.",
        fix: "Always default to strict equality ('===') and strict inequality ('!==').",
      },
      {
        mistake: "Unhandled Asynchronous Rejections in Promises",
        explanation: "Failing to attach .catch() or wrapping await in try/catch triggers UnhandledPromiseRejection errors.",
        fix: "Always wrap await statements in 'try { ... } catch (err) { ... }' blocks.",
      },
      {
        mistake: "Shallow Copy vs Deep Copy with Object.assign / Spread",
        explanation: "Using {...obj} or Object.assign({}, obj) only copies top-level properties; nested objects remain referenced by memory address.",
        fix: "Use 'structuredClone(obj)' in modern JavaScript for true deep copies.",
      },
    ],
    interviewTips: [
      "Master the JavaScript Event Loop: call stack, microtask queue (Promise, queueMicrotask), and macrotask queue (setTimeout, setInterval).",
      "Understand closures and lexical scoping: how inner functions retain access to their outer enclosing scope variables.",
      "Know prototype inheritance: how '__proto__' links to 'prototype' and how ES6 class syntax maps to prototype chains under the hood.",
    ],
    relatedInterviewGuideUrl: "/blog/javascript-interview-questions",
    relatedInterviewGuideTitle: "Top 25 JavaScript Interview Questions & Answers",
  },

  cpp: {
    id: "cpp",
    name: "C++",
    slug: "online-cpp-compiler",
    route: "/tools/online-cpp-compiler",
    monacoLanguage: "cpp",
    compilerEngine: "Wandbox / Piston Isolated Runner",
    runtimeVersion: "GCC 13.2.0 (C++20 Standard)",
    h1Title: "Online C++ Compiler — Write & Run C++ Online",
    metaTitle: "Online C++ Compiler – Write and Run C++ Code | Veyrai",
    metaDescription:
      "Write, compile and run C++ code online with Veyrai. Modern C++20 with STL vectors, maps, algorithms, and isolated GCC execution.",
    primaryKeywords: [
      "online C++ compiler",
      "C++ compiler",
      "run C++ online",
      "C++20 online compiler",
      "modern C++ sandbox",
      "GCC C++ compiler online",
    ],
    starterCode: `#include <iostream>

int main() {
    std::cout << "Hello, Veyrai!" << std::endl;
    return 0;
}`,
    defaultStdin: "",
    overview:
      "Veyrai's Online C++ Compiler is powered by GCC 13.2.0 under the modern C++20 standard. It provides native support for Standard Template Library (STL) containers (vector, unordered_map, priority_queue), smart pointers (unique_ptr, shared_ptr), lambdas, and fast standard I/O for competitive programming and systems engineering interviews.",
    gettingStartedSteps: [
      {
        step: 1,
        title: "Modern C++20 Standard",
        desc: "Write modern C++ with auto type inference, range-based for loops, structured bindings, and STL algorithms out of the box.",
      },
      {
        step: 2,
        title: "Fast Standard Input & Output",
        desc: "Use std::cin and std::cout. For high-volume competitive programming inputs, include 'std::ios_base::sync_with_stdio(false); std::cin.tie(NULL);'.",
      },
      {
        step: 3,
        title: "Full STL Included",
        desc: "Include headers like <vector>, <string>, <unordered_map>, <algorithm>, and <memory>. All headers compile with high-level optimization flags.",
      },
      {
        step: 4,
        title: "Prepare for High-Frequency Trading & Systems Roles",
        desc: "After testing your C++ algorithms, practice answering tough questions on memory layout, move semantics, and cache locality in Veyrai AI interviews.",
      },
    ],
    samples: [
      {
        id: "cin-parsing",
        title: "1. Standard Input with cin & cout",
        description: "Parse space-separated words and numbers from stdin using stream operators.",
        defaultStdin: "Algorithm 42",
        code: `#include <iostream>
#include <string>

int main() {
    std::string topic;
    int number;

    std::cout << "Reading topic and number from stdin...\\n";
    if (std::cin >> topic >> number) {
        std::cout << "Topic parsed: " << topic << std::endl;
        std::cout << "Value parsed: " << number << std::endl;
        std::cout << "Squared:      " << (number * number) << std::endl;
    } else {
        std::cout << "Please provide inputs in the stdin drawer.\\n";
    }
    return 0;
}`,
        timeComplexity: "O(1)",
        spaceComplexity: "O(1)",
      },
      {
        id: "vector-sort-binary-search",
        title: "2. Vector Sorting & Binary Search with STL",
        description: "Utilize std::vector and std::lower_bound for fast binary searching over numeric data.",
        defaultStdin: "",
        code: `#include <iostream>
#include <vector>
#include <algorithm>

int main() {
    std::vector<int> numbers = { 45, 12, 85, 32, 89, 39, 69, 44, 42 };

    // Sort in ascending order
    std::sort(numbers.begin(), numbers.end());

    std::cout << "Sorted vector: ";
    for (int n : numbers) std::cout << n << " ";
    std::cout << std::endl;

    int target = 44;
    auto it = std::lower_bound(numbers.begin(), numbers.end(), target);

    if (it != numbers.end() && *it == target) {
        std::cout << "Found target " << target << " at index: " 
                  << std::distance(numbers.begin(), it) << std::endl;
    } else {
        std::cout << "Target " << target << " not found." << std::endl;
    }

    return 0;
}`,
        timeComplexity: "O(N log N)",
        spaceComplexity: "O(1)",
      },
      {
        id: "lru-cache-structure",
        title: "3. Frequency Counter with std::unordered_map",
        description: "Count character frequencies in linear time with O(1) average lookup using hash tables.",
        defaultStdin: "",
        code: `#include <iostream>
#include <string>
#include <unordered_map>

int main() {
    std::string text = "veyrai artificial intelligence interview platform";
    std::unordered_map<char, int> freq;

    for (char c : text) {
        if (c != ' ') {
            freq[c]++;
        }
    }

    std::cout << "Character Frequencies for: \\"" << text << "\\"\\n";
    for (const auto& [ch, count] : freq) {
        if (count > 2) {
            std::cout << "  '" << ch << "' appeared " << count << " times\\n";
        }
    }

    return 0;
}`,
        timeComplexity: "O(N)",
        spaceComplexity: "O(K) where K is unique chars",
      },
    ],
    commonMistakes: [
      {
        mistake: "Off-by-One Array Indexing & Segmentation Fault",
        explanation: "Accessing 'vec[vec.size()]' accesses out-of-bounds memory. In release builds, 'operator[]' does not perform bounds checking.",
        fix: "Use 'vec.at(index)' during development for bounds-checked access, or verify 'index < vec.size()'.",
      },
      {
        mistake: "Iterator Invalidation",
        explanation: "Inserting or deleting elements from containers like std::vector can trigger reallocation, making existing pointers and iterators dangling.",
        fix: "Capture returned iterators from erase() or push_back(), e.g. 'it = vec.erase(it);'.",
      },
      {
        mistake: "Forgetting Virtual Destructor in Base Classes",
        explanation: "Deleting a derived class object through a pointer to a base class without a virtual destructor causes undefined behavior and resource leaks.",
        fix: "Always declare virtual destructors: 'virtual ~Base() = default;' in polymorphic base classes.",
      },
    ],
    interviewTips: [
      "Understand Move Semantics (rvalue references '&&' and std::move) to eliminate unnecessary deep copying of large buffers.",
      "Know the difference between std::unique_ptr (exclusive ownership, zero runtime overhead) and std::shared_ptr (reference counting, atomic overhead).",
      "Explain time complexities of STL containers: vector vs deque vs list, and unordered_map (hash table) vs map (Red-Black tree).",
    ],
    relatedInterviewGuideUrl: "/coding-interview",
    relatedInterviewGuideTitle: "Veyrai AI Coding Interview Preparation",
  },
};
