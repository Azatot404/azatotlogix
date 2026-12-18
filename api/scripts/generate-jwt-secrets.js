const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const args = process.argv.slice(2);
const shouldWriteEnv = args.includes("--write") || args.includes("-w");
const forceOverwrite = args.includes("--force") || args.includes("-f");

function generateSecret(bytes = 64) {
  return crypto.randomBytes(bytes).toString("hex");
}

const accessSecret = generateSecret(64);
const refreshSecret = generateSecret(64);

if (!shouldWriteEnv) {
  console.log(`JWT_ACCESS_SECRET=${accessSecret}`);
  console.log(`JWT_REFRESH_SECRET=${refreshSecret}`);
  console.log(
    "\nСовет: запустите с флагом --write, чтобы автоматически записать или обновить ключи в .env",
  );
  process.exit(0);
}

const envPath = path.resolve(process.cwd(), ".env");
let envContent = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";

function upsertEnvKey(content, key, value) {
  const regex = new RegExp(`^${key}=.*$`, "m");
  if (regex.test(content)) {
    const currentMatch = content.match(regex)[0];
    const currentValue = currentMatch.slice(key.length + 1).trim();
    const isPlaceholder =
      !currentValue ||
      currentValue.includes("your_") ||
      currentValue.includes("change_me");

    if (!forceOverwrite && !isPlaceholder) {
      console.log(
        `Пропущено ${key} (уже задано; используйте --force для перезаписи)`,
      );
      return content;
    }
    return content.replace(regex, `${key}=${value}`);
  }

  const separator = content.length === 0 || content.endsWith("\n") ? "" : "\n";
  return `${content}${separator}${key}=${value}\n`;
}

envContent = upsertEnvKey(envContent, "JWT_ACCESS_SECRET", accessSecret);
envContent = upsertEnvKey(envContent, "JWT_REFRESH_SECRET", refreshSecret);

fs.writeFileSync(envPath, envContent, "utf8");
console.log("Секреты обновлены в файле .env");
