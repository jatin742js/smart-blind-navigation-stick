import fs from "fs";
import path from "path";
import crypto from "crypto";
import dotenv from "dotenv";

const envPath = path.resolve(process.cwd(), ".env");

dotenv.config();

export function getOrCreateDeviceApiKey() {
  let apiKey = process.env.DEVICE_API_KEY;

  // Already exists
  if (apiKey && apiKey.trim() !== "") {
    return apiKey.trim();
  }

  // Generate secure random API key
  apiKey = crypto.randomBytes(32).toString("hex");

  let envContent = "";

  if (fs.existsSync(envPath)) {
    envContent = fs.readFileSync(envPath, "utf8");
  }

  if (envContent.includes("DEVICE_API_KEY=")) {
    envContent = envContent.replace(
      /^DEVICE_API_KEY=.*$/m,
      `DEVICE_API_KEY="${apiKey}"`
    );
  } else {
    envContent += `\nDEVICE_API_KEY="${apiKey}"\n`;
  }

  fs.writeFileSync(envPath, envContent);

  process.env.DEVICE_API_KEY = apiKey;

  console.log("======================================");
  console.log("DEVICE API KEY GENERATED");
  console.log(apiKey);
  console.log("======================================");

  return apiKey;
}