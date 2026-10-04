async function testCodeExecution() {
  console.log("Testing POST http://localhost:3000/api/code/execute ...");

  // 1. Valid python code
  const res1 = await fetch("http://localhost:3000/api/code/execute", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      language: "python",
      code: "print('Hello from Veyra Sandbox!')\nprint(10 + 25)",
    }),
  });

  const data1 = await res1.json();
  console.log("Test 1 (Valid Python) Status:", res1.status);
  console.log("Result 1:", data1);

  // 2. Python with test cases
  const res2 = await fetch("http://localhost:3000/api/code/execute", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      language: "python",
      code: `def solution(a, b):
    return a + b
`,
      testCases: [
        { name: "2 + 3", input: "solution(2, 3)", expected: "5" },
        { name: "10 + -5", input: "solution(10, -5)", expected: "5" },
      ],
    }),
  });

  const data2 = await res2.json();
  console.log("\nTest 2 (Test Cases) Status:", res2.status);
  console.log("Result 2:", data2);

  // 3. Syntax error
  const res3 = await fetch("http://localhost:3000/api/code/execute", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      language: "python",
      code: "def broken(\n",
    }),
  });

  const data3 = await res3.json();
  console.log("\nTest 3 (Syntax Error) Status:", res3.status);
  console.log("Result 3:", data3);
}

testCodeExecution();
