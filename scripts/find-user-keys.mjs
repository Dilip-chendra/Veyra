import fs from "fs";
import readline from "readline";

const rl = readline.createInterface({
  input: fs.createReadStream("C:/Users/admin/.gemini/antigravity/brain/4d99cd2a-0581-49f0-a6b5-f873b56d3bd0/.system_generated/logs/transcript.jsonl")
});

rl.on("line", (line) => {
  try {
    const obj = JSON.parse(line);
    if (obj.type === "USER_INPUT") {
      const text = obj.content || "";
      if (text.toLowerCase().includes("key") || text.toLowerCase().includes("openrouter") || text.toLowerCase().includes("gemini") || text.toLowerCase().includes("sk-")) {
        console.log("--- USER INPUT STEP", obj.step_index, "---");
        console.log(text);
      }
    }
  } catch (e) {}
});
