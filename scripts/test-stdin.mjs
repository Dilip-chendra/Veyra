import "dotenv/config";
import { CodeExecutionService } from "../src/lib/services/codeExecutionService.ts";

async function testStdin() {
  const pyCode = `name = input()
print(f"Hello, {name}!")`;
  const pyRes = await CodeExecutionService.executeCode("python", pyCode, "Dilip");
  console.log("Python stdin:", JSON.stringify(pyRes.stdout));

  const cCode = `#include <stdio.h>
int main() {
    int a, b;
    if (scanf("%d %d", &a, &b) == 2) {
        printf("Sum: %d\\n", a + b);
    }
    return 0;
}`;
  const cRes = await CodeExecutionService.executeCode("c", cCode, "15 25");
  console.log("C stdin:", JSON.stringify(cRes.stdout));

  const cppCode = `#include <iostream>
#include <string>
int main() {
    std::string s;
    std::cin >> s;
    std::cout << "Word: " << s << std::endl;
    return 0;
}`;
  const cppRes = await CodeExecutionService.executeCode("cpp", cppCode, "Algorithm");
  console.log("C++ stdin:", JSON.stringify(cppRes.stdout));

  const javaCode = `import java.util.Scanner;
public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        String s = sc.next();
        System.out.println("Java: " + s);
    }
}`;
  const javaRes = await CodeExecutionService.executeCode("java", javaCode, "VeyraiCloud");
  console.log("Java stdin:", JSON.stringify(javaRes.stdout));
}

testStdin().catch(console.error);
