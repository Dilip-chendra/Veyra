import "dotenv/config";
import { CodeExecutionService } from "../src/lib/services/codeExecutionService.ts";

async function main() {
  const tests = [
    { lang: "python", code: 'print("Hello, Veyrai!")' },
    { lang: "javascript", code: 'console.log("Hello, Veyrai!");' },
    {
      lang: "java",
      code: `public class Main {
    public static void main(String[] args) {
        System.out.println("Hello, Veyrai!");
    }
}`,
    },
    {
      lang: "c",
      code: `#include <stdio.h>

int main() {
    printf("Hello, Veyrai!\\n");
    return 0;
}`,
    },
    {
      lang: "cpp",
      code: `#include <iostream>

int main() {
    std::cout << "Hello, Veyrai!" << std::endl;
    return 0;
}`,
    },
  ];

  for (const t of tests) {
    console.log(`Testing ${t.lang}...`);
    const res = await CodeExecutionService.executeCode(t.lang, t.code);
    console.log(`  Exit code: ${res.exitCode}`);
    console.log(`  Stdout: ${JSON.stringify(res.stdout)}`);
    if (res.stderr) console.log(`  Stderr: ${JSON.stringify(res.stderr)}`);
  }
}

main().catch(console.error);
