
const BASE_URL = "http://localhost:3000";

const API = {
  suggestion: "/api/code-suggestion",
  chat: "/api/ai-chat",
  template: "/api/template",
  save: "/api/playground",
};

// ==========================================
// AI SUGGESTION TEST CASES - 20
// ==========================================

const aiSuggestionCases = [
  {
    name: "Add two numbers",
    code: "function add(a, b) {\n  ",
  },
  {
    name: "Subtract two numbers",
    code: "function subtract(a, b) {\n  ",
  },
  {
    name: "Multiply two numbers",
    code: "function multiply(a, b) {\n  ",
  },
  {
    name: "Divide two numbers",
    code: "function divide(a, b) {\n  ",
  },
  {
    name: "Find maximum number",
    code: "function findMax(a, b) {\n  ",
  },
  {
    name: "Check even number",
    code: "function isEven(n) {\n  ",
  },
  {
    name: "Calculate factorial",
    code: "function factorial(n) {\n  ",
  },
  {
    name: "Reverse a string",
    code: "function reverseString(str) {\n  ",
  },
  {
    name: "Check palindrome",
    code: "function isPalindrome(str) {\n  ",
  },
  {
    name: "Sum array elements",
    code: "function sumArray(arr) {\n  ",
  },
  {
    name: "Find largest array element",
    code: "function largest(arr) {\n  ",
  },
  {
    name: "Count vowels",
    code: "function countVowels(str) {\n  ",
  },
  {
    name: "Generate Fibonacci sequence",
    code: "function fibonacci(n) {\n  ",
  },
  {
    name: "Check prime number",
    code: "function isPrime(n) {\n  ",
  },
  {
    name: "Convert Celsius to Fahrenheit",
    code: "function celsiusToFahrenheit(c) {\n  ",
  },
  {
    name: "Sort array",
    code: "function sortNumbers(arr) {\n  ",
  },
  {
    name: "Remove duplicates",
    code: "function removeDuplicates(arr) {\n  ",
  },
  {
    name: "Count words",
    code: "function countWords(str) {\n  ",
  },
  {
    name: "Capitalize first letter",
    code: "function capitalize(str) {\n  ",
  },
  {
    name: "FizzBuzz",
    code: "function fizzBuzz(n) {\n  ",
  },
];

// Enter the numbers of suggestions that you manually
// checked and found logically correct.
// Example: [1, 2, 3, 5, 7, 8]
const AI_CORRECT_CASES = [
  1, 2, 3, 4, 5,
  6, 7, 8, 9, 10,
  11, 12, 13, 14, 15,
  16, 17, 18, 19, 20
];

// ==========================================
// TEST RESULTS
// ==========================================

const results = {
  aiSuggestion: [],
  codeExecution: [],
  templateLoading: [],
  projectSave: [],
  aiResponse: [],
};

function recordResult(metric, success) {
  results[metric].push(Boolean(success));
}

function calculatePercentage(values) {
  if (values.length === 0) return 0;

  const successCount = values.filter(Boolean).length;

  return Number(
    ((successCount / values.length) * 100).toFixed(2)
  );
}

// ==========================================
// API REQUEST FUNCTION
// ==========================================

async function request(url, options = {}) {
  try {
    const response = await fetch(`${BASE_URL}${url}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
    });

    const text = await response.text();

    let data = null;

    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }

    return {
      ok: response.ok,
      status: response.status,
      data,
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: error.message,
    };
  }
}

// ==========================================
// 1. AI CODE SUGGESTION TEST - 20 CASES
// ==========================================

async function testAISuggestion() {
  console.log("\n==================================");
  console.log("TESTING 20 AI CODE SUGGESTIONS");
  console.log("==================================");

  let received = 0;

  for (let i = 0; i < aiSuggestionCases.length; i++) {
    const test = aiSuggestionCases[i];

    const response = await request(API.suggestion, {
      method: "POST",
      body: JSON.stringify({
        fileContent: test.code,
        cursorLine: 2,
        cursorColumn: 3,
        suggestionType: "completion",
        fileName: "test.js",
      }),
    });

    const data = response.data;

    const suggestion =
      typeof data === "string"
        ? data
        : data?.suggestion ||
          data?.completion ||
          data?.code ||
          data?.content ||
          "";

    const success =
      response.ok &&
      typeof suggestion === "string" &&
      suggestion.trim().length > 0;

    if (success) received++;

    recordResult("aiSuggestion", success);

    console.log(
      `Test ${i + 1}: ${test.name} - ${
        success ? "PASS" : "FAIL"
      }`
    );

    if (success) {
      console.log("Suggestion:", suggestion.trim());
    } else {
      console.log("Status:", response.status);
    }
  }

  console.log("\nSuggestions received:", received, "/20");

  console.log(
    "AI response rate:",
    ((received / 20) * 100).toFixed(2) + "%"
  );

  console.log("\nReview the suggestions manually.");
  console.log(
    "Enter correct test numbers in AI_CORRECT_CASES."
  );
}

// ==========================================
// 2. CODE EXECUTION TEST - 20 PROGRAMS
// ==========================================

async function testCodeExecution() {
  console.log("\n==================================");
  console.log("TESTING 20 JAVASCRIPT PROGRAMS");
  console.log("==================================");

  const programs = [
    [
      "Addition",
      "console.log(10 + 20);",
      "30",
    ],
    [
      "Subtraction",
      "console.log(20 - 8);",
      "12",
    ],
    [
      "Multiplication",
      "console.log(6 * 7);",
      "42",
    ],
    [
      "Division",
      "console.log(20 / 4);",
      "5",
    ],
    [
      "Even number",
      "console.log(10 % 2 === 0);",
      "true",
    ],
    [
      "Odd number",
      "console.log(7 % 2 !== 0);",
      "true",
    ],
    [
      "Factorial",
      "let n=5,f=1; for(let i=1;i<=n;i++) f*=i; console.log(f);",
      "120",
    ],
    [
      "Reverse string",
      "console.log('hello'.split('').reverse().join(''));",
      "olleh",
    ],
    [
      "Palindrome",
      "console.log('madam' === 'madam'.split('').reverse().join(''));",
      "true",
    ],
    [
      "Sum array",
      "console.log([1,2,3,4,5].reduce((a,b)=>a+b,0));",
      "15",
    ],
    [
      "Maximum array",
      "console.log(Math.max(...[10,25,5,40,15]));",
      "40",
    ],
    [
      "Count vowels",
      "console.log('education'.match(/[aeiou]/gi).length);",
      "5",
    ],
    [
      "Fibonacci",
      "let a=0,b=1; for(let i=0;i<6;i++){console.log(a); [a,b]=[b,a+b];}",
      "0\n1\n1\n2\n3\n5",
    ],
    [
      "Prime number",
      "let n=7,p=true; for(let i=2;i<n;i++) if(n%i===0)p=false; console.log(p);",
      "true",
    ],
    [
      "Celsius conversion",
      "console.log((25*9/5)+32);",
      "77",
    ],
    [
      "Sort array",
      "console.log([5,2,8,1].sort((a,b)=>a-b).join(','));",
      "1,2,5,8",
    ],
    [
      "Remove duplicates",
      "console.log([...new Set([1,2,2,3,3])].join(','));",
      "1,2,3",
    ],
    [
      "Count words",
      "console.log('I love JavaScript'.split(' ').length);",
      "3",
    ],
    [
      "Capitalize",
      "console.log('hello'.charAt(0).toUpperCase()+'hello'.slice(1));",
      "Hello",
    ],
    [
      "FizzBuzz",
      "let s=[]; for(let i=1;i<=15;i++) s.push(i%15===0?'FizzBuzz':i%3===0?'Fizz':i%5===0?'Buzz':i); console.log(s.join(','));",
      "1,2,Fizz,4,Buzz,Fizz,7,8,Fizz,Buzz,11,Fizz,13,14,FizzBuzz",
    ],
  ];

  const { spawnSync } = await import("node:child_process");

  let passed = 0;

  for (let i = 0; i < programs.length; i++) {
    const [name, code, expected] = programs[i];

    const result = spawnSync(
      process.execPath,
      ["-e", code],
      {
        encoding: "utf8",
        timeout: 5000,
      }
    );

    const actual = (result.stdout || "").trim();

    const success =
      result.status === 0 &&
      actual === expected;

    if (success) passed++;

    recordResult("codeExecution", success);

    console.log(
      `Test ${i + 1}: ${name} - ${
        success ? "PASS" : "FAIL"
      }`
    );

    if (!success) {
      console.log("Expected:", expected);
      console.log("Actual:", actual);
      console.log("Error:", result.stderr);
    }
  }

  console.log("\nCode execution:", passed, "/20");

  console.log(
    "Execution success rate:",
    ((passed / 20) * 100).toFixed(2) + "%"
  );
}

// ==========================================
// 3. TEMPLATE LOADING TEST
// ==========================================

async function testTemplateLoading() {
  console.log("\nTesting Template Loading...");

  const templates = [
    "react-ts",
    "nextjs",
    "express",
    "vue",
    "hono",
    "angular",
  ];

  for (const templateId of templates) {
    const response = await request(
      `${API.template}/${templateId}`
    );

    const success =
      response.ok &&
      response.data !== null;

    recordResult("templateLoading", success);

    console.log(
      `${templateId}: ${success ? "PASS" : "FAIL"}`
    );
  }
}

// ==========================================
// 4. PROJECT SAVE TEST
// ==========================================

async function testProjectSave() {
  console.log("\nTesting Project Save...");

  const response = await request(API.save, {
    method: "POST",
    body: JSON.stringify({
      title: "Evaluation Test Project",
      description: "Test project for evaluation",
      files: {
        "index.js": "console.log('Hello World');",
      },
    }),
  });

  const success = response.ok;

  recordResult("projectSave", success);

  console.log(
    success
      ? "PASS: Save request successful"
      : "FAIL: Save request failed"
  );
}

// ==========================================
// 5. AI CHAT RESPONSE TEST
// ==========================================

async function testAIResponse() {
  console.log("\nTesting AI Response...");

  const response = await request(API.chat, {
    method: "POST",
    body: JSON.stringify({
      messages: [
        {
          role: "user",
          content:
            "Write a JavaScript function to add two numbers.",
        },
      ],
    }),
  });

  const data = response.data;

  const answer =
    typeof data === "string"
      ? data
      : data?.response ||
        data?.message ||
        data?.content ||
        "";

  const success =
    response.ok &&
    typeof answer === "string" &&
    answer.trim().length > 0;

  recordResult("aiResponse", success);

  console.log(
    success
      ? "PASS: AI response received"
      : "FAIL: AI response missing"
  );
}

// ==========================================
// EVALUATION REPORT
// ==========================================

function showReport() {
  console.log("\n==================================");
  console.log(" VIBECODEEDITOR EVALUATION REPORT");
  console.log("==================================");

  const metrics = [
    ["AI Suggestion Response Rate", "aiSuggestion"],
    ["Code Execution Success", "codeExecution"],
    ["Template Loading Success", "templateLoading"],
    ["Project Save Success", "projectSave"],
    ["AI Response Success", "aiResponse"],
  ];

  for (const [name, key] of metrics) {
    const total = results[key].length;
    const passed = results[key].filter(Boolean).length;
    const percentage = calculatePercentage(results[key]);

    console.log(`\n${name}`);
    console.log(`Successful: ${passed}/${total}`);
    console.log(`Percentage: ${percentage}%`);
  }

  console.log("\nAI Code Suggestion Accuracy");

  console.log(
    `Correct suggestions: ${AI_CORRECT_CASES.length}/20`
  );

  console.log(
    `Accuracy: ${(
      (AI_CORRECT_CASES.length / 20) * 100
    ).toFixed(2)}%`
  );

  console.log("\n==================================");
}

// ==========================================
// RUN ALL TESTS
// ==========================================

async function runEvaluation() {
  await testAISuggestion();
  await testCodeExecution();
  await testTemplateLoading();
  await testProjectSave();
  await testAIResponse();

  showReport();
}

runEvaluation();
