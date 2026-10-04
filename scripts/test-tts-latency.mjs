import { SignJWT } from "jose";

const JWT_SECRET = new TextEncoder().encode(
  process.env.AUTH_SECRET || "veyra_jwt_auth_secret_key_production_grade_32_chars"
);

async function testTTSLatency() {
  console.log("Measuring Cartesia Sonic-3.6 TTS Time-To-First-Audio with valid session...");

  const token = await new SignJWT({
    userId: "cmu9h9f3z001wvo44cj6lrupu",
    email: "dilip.madagari@gmail.com",
    name: "Dilip",
    role: "CANDIDATE",
    orgId: null,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(JWT_SECRET);

  const text = "When relying on Redis as a cache, how do you mitigate cache stampede and ensure data consistency during database updates?";
  const t0 = performance.now();

  const response = await fetch("http://localhost:3000/api/cartesia/tts", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `veyra_session=${token}`,
    },
    body: JSON.stringify({
      text,
      gender: "female",
    }),
  });

  const headersReceived = Math.round(performance.now() - t0);
  console.log(`TTS Response Headers Received: HTTP ${response.status} in ${headersReceived}ms`);

  if (!response.body) {
    console.error("No body in response");
    return;
  }

  const reader = response.body.getReader();
  let firstChunkTime = null;
  let totalBytes = 0;
  let chunkCount = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!firstChunkTime) {
      firstChunkTime = Math.round(performance.now() - t0);
      console.log(`>>> FIRST AUDIO CHUNK RECEIVED: ${firstChunkTime}ms (Time-to-First-Audio)`);
    }
    totalBytes += value.length;
    chunkCount++;
  }

  const totalTime = Math.round(performance.now() - t0);
  console.log(`TTS Stream Completed: ${chunkCount} chunks, ${totalBytes} bytes in ${totalTime}ms`);
}

testTTSLatency();
