// Cài đặt gửi thông báo, chạy MỘT lần cho project Supabase đã link: npm run push:setup
// Tạo khoá VAPID và khoá gọi function, lưu vào Edge Function secrets và Vault. Không in khoá ra màn hình.
// Tạo lại khoá sẽ làm mọi máy đã bật thông báo phải bật lại, nên đã cài thì script dừng.
import { spawnSync } from "node:child_process";
import { createECDH, randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const cli = join(import.meta.dirname, "../node_modules/supabase/dist/supabase.js");
function supabase(args, capture = false) {
  const result = spawnSync(process.execPath, [cli, ...args], { encoding: "utf8", stdio: capture ? "pipe" : "inherit" });
  if (result.status !== 0) throw new Error(`Lệnh lỗi: supabase ${args[0]} ${args[1]}\n${result.stderr ?? ""}`);
  return result.stdout;
}

const ref = readFileSync(join(import.meta.dirname, "../supabase/.temp/project-ref"), "utf8").trim();
const existing = supabase(["db", "query", "--remote", "--read-only", "--output", "json",
  "select count(*)::int as installed from vault.secrets where name in ('push_url', 'push_secret', 'vapid_public_key')"], true);
const installed = Number(existing.match(/"installed":\s*(\d+)/)?.[1] ?? NaN);
if (installed === 3) {
  console.log("Đã cài từ trước. Muốn cập nhật function thì chạy: npm run push:deploy");
  process.exit();
}
if (installed !== 0) throw new Error("Không đọc được trạng thái Vault, hoặc Vault chỉ có một phần khoá. Kiểm tra trước khi chạy lại.");

const ecdh = createECDH("prime256v1");
const publicKey = ecdh.generateKeys("base64url");
const privateKey = Buffer.from(ecdh.getPrivateKey("hex").padStart(64, "0"), "hex").toString("base64url");
const secret = randomBytes(32).toString("hex");

const dir = mkdtempSync(join(tmpdir(), "nha-minh-"));
try {
  const envFile = join(dir, "push.env");
  const sqlFile = join(dir, "push.sql");
  writeFileSync(envFile, `VAPID_PUBLIC_KEY=${publicKey}\nVAPID_PRIVATE_KEY=${privateKey}\nPUSH_SECRET=${secret}\n`, { mode: 0o600 });
  writeFileSync(sqlFile, `select count(vault.create_secret(value, name)) from (values
    ('https://${ref}.supabase.co/functions/v1/push', 'push_url'),
    ('${secret}', 'push_secret'),
    ('${publicKey}', 'vapid_public_key')) as s (value, name);\n`, { mode: 0o600 });
  supabase(["secrets", "set", "--env-file", envFile]);
  supabase(["functions", "deploy", "push", "assign", "--use-api"]);
  // Ghi Vault sau cùng: có push_url thì cron mới bắt đầu gọi function.
  supabase(["db", "query", "--remote", "--file", sqlFile]);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log("Xong. Mở app, vào Nhà → Thông báo, bật rồi bấm Gửi thử.");
