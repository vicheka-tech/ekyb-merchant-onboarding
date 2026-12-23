import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
// The ops password comes from the same .env.local file as the app
const ENV_FILE = new URL("../.env.local", import.meta.url).pathname;
if (!process.env.OPS_PASSWORD && existsSync(decodeURIComponent(ENV_FILE))) process.loadEnvFile(decodeURIComponent(ENV_FILE));
const OPS_PASSWORD = process.env.OPS_PASSWORD;
if (!OPS_PASSWORD) throw new Error("Set OPS_PASSWORD in .env.local first (see .env.example).");
const B = process.argv[2] ?? "http://localhost:3123";
const only = process.argv[3];
const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }), args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
const errors = [];
let phoneSeq = Date.now() % 100000;
const newPhone = () => "0127" + String(phoneSeq++).padStart(5, "0");

async function phoneCtx(base = B, geo = { latitude: 11.57, longitude: 104.9, accuracy: 20 }) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: ["geolocation", "camera"], geolocation: geo, baseURL: base });
  const page = await ctx.newPage();
  globalThis.lastPage = page;
  page.on("pageerror", (e) => errors.push(`${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/tile|ERR_TUNNEL|401|Failed to load resource|TensorFlow Lite|XNNPACK/.test(m.text())) errors.push("console: " + m.text()); });
  return { ctx, page };
}
const shot = (page, name) => page.screenshot({ path: `/tmp/shots/t-${name}.png` });

async function signIn(page, phone) {
  await page.goto("/apply");
  await page.getByRole("button", { name: "Get started" }).click();
  await page.getByPlaceholder("012 345 678").fill(phone);
  await page.getByRole("button", { name: "Send code" }).click();
  await page.getByText("Fill in code").click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
}
// No sample buttons in the app any more: upload the sample files like a real user picking a photo
const SAMPLE_DIR = new URL("../public/samples/", import.meta.url).pathname;
const FILES = {
  "Chan Sophea": "id-chan-sophea.png", "Keo Vannak": "id-keo-vannak.png", "Lim Sreymom": "id-lim-sreymom.png",
  "Phan Rithy": "passport-phan-rithy.png", "Sok Dara": "id-sok-dara.png", "Nguon Bopha": "id-nguon-bopha.png",
  "Kampot Pepper": "patent-kampot-pepper-cafe.png", "Glow Beauty": "patent-glow-beauty-salon.png", "Phone Fix": "patent-phone-fix-plus.png",
  "Sample selfie": "selfie-sample.jpg", "Sample shop photo": "shop-sample.jpg",
};
const COMPANY = { "Angkor Fresh Mart": "angkor-fresh-mart", "Mekong Trading": "mekong-trading", "Golden Lotus": "golden-lotus" };
async function pickSample(page, label) {
  let file = Object.entries(FILES).find(([k]) => label.startsWith(k))?.[1];
  if (!file && COMPANY[label]) file = `${(await page.getByText("Your MOC certificate").isVisible()) ? "moc" : "patent"}-${COMPANY[label]}.png`;
  if (!file) throw new Error("no sample file for " + label);
  if (file.startsWith("selfie")) {
    const [ch] = await Promise.all([page.waitForEvent("filechooser"), page.getByText("Camera not working? Upload a selfie").click()]);
    return ch.setFiles(SAMPLE_DIR + file);
  }
  await page.locator('input[type="file"]').first().setInputFiles(SAMPLE_DIR + file);
}
// A clear photo the app doesn't know: the sample with one extra byte at the end
const clearPhoto = (file) => ({ name: "photo.png", mimeType: "image/png", buffer: Buffer.concat([readFileSync(SAMPLE_DIR + file), Buffer.from([0])]) });
/** A bad photo shows the warning and there is no way to go on with it. */
async function badPhotoStops(page, file = SAMPLE_DIR + "shop-sample.jpg", why = "is cut off") {
  await page.locator('input[type="file"]').first().setInputFiles(file);
  await page.getByText(why).waitFor();
  await page.getByText("Let's retake this photo").waitFor();
  await page.getByText("Take a new photo or upload a clearer one below to continue.").waitFor();
  assert.equal(await page.getByText(/Use this photo/).count(), 0);
  assert.equal(await page.getByRole("button", { name: /Continue|Next|Save details|Looks right/ }).count(), 0);
  await page.getByRole("button", { name: "Open camera" }).waitFor(); // comes back once the photo is checked
}
async function business(page, { name, cat = "Food & drinks", vol = "$500 – $2,000", prov = "Phnom Penh" }) {
  await page.getByText("What's your shop called?").waitFor();
  await page.locator("input").first().fill(name);
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: cat, exact: true }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByText("About how much money").waitFor();
  await page.getByRole("button", { name: vol }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByText("Where is the shop?").waitFor();
  await page.locator("select").selectOption(prov);
  await page.locator("input").last().fill("Street 1, near the market");
  await page.getByRole("button", { name: "Continue" }).click();
}
async function idScan(page, sample, passport = false) {
  await page.getByText(/Scan (the front of your ID card|your passport)/).waitFor();
  if (passport) await page.getByRole("button", { name: "Passport", exact: true }).click();
  await pickSample(page, sample);
  await page.getByText(/We read your/).waitFor();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
}
async function selfie(page) {
  await page.getByText("quick selfie").waitFor();
  // The live check needs a real face turning (a photo can't); automated runs use the sample photo,
  // which still has to pass the on-device face check, and goes to manual review as "uploaded".
  await pickSample(page, "Sample selfie");
  await page.getByText("Selfie saved").waitFor({ timeout: 20000 });
  await page.getByRole("button", { name: "Continue", exact: true }).click();
}
async function shopPhoto(page) {
  await page.getByText("Take a photo of your shop").waitFor({ timeout: 15000 });
  await page.getByText("Location on").waitFor();
  await pickSample(page, "Sample shop photo");
  await page.getByText("Shop photo saved").waitFor();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
}
async function submit(page) {
  await page.getByText("Check and submit").waitFor({ timeout: 10000 });
  await page.locator('input[type="checkbox"]').check();
  await page.getByRole("button", { name: "Submit application" }).click();
}
async function companyDocs(page, co) {
  await page.getByText("Your MOC certificate").waitFor();
  await pickSample(page, co);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByText("Now your patent tax certificate").waitFor();
  await pickSample(page, co);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByText("Both certificates added").waitFor();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: /Yes, that/ }).click();
}

const results = [];
async function scenario(name, fn) {
  if (only && !name.includes(only)) return;
  const t = Date.now();
  try { await fn(); results.push(`PASS ${name} (${((Date.now() - t) / 1000).toFixed(1)}s)`); }
  catch (e) { results.push(`FAIL ${name}: ${e.message.split("\n").slice(0, 3).join(" | ")}`); await globalThis.lastPage?.screenshot({ path: `/tmp/shots/fail-${name.replace(/\W+/g, "_")}.png` }).catch(() => {}); }
}

await scenario("individual clean -> submitted", async () => {
  const { page, ctx } = await phoneCtx();
  await signIn(page, newPhone());
  await page.getByText("Individual seller").click(); await page.getByRole("button", { name: "Continue", exact: true }).click();
  await business(page, { name: "Sophea Noodles" });
  await idScan(page, "Chan Sophea");
  await selfie(page);
  await shopPhoto(page);
  await submit(page);
  await page.getByText("Application submitted").waitFor({ timeout: 10000 });
  await shot(page, "khqr");
  await ctx.close();
});

await scenario("cafe passport -> submitted", async () => {
  const { page, ctx } = await phoneCtx(B, { latitude: 10.61, longitude: 104.18, accuracy: 20 });
  await signIn(page, newPhone());
  await page.getByText("Registered shop").click(); await page.getByRole("button", { name: "Continue", exact: true }).click();
  await pickSample(page, "Kampot Pepper");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: /Yes, that/ }).click();
  await business(page, { name: "Kampot Pepper Cafe", prov: "Kampot" });
  await idScan(page, "Phan Rithy", true);
  await selfie(page);
  await shopPhoto(page);
  await submit(page);
  await page.getByText("Application submitted").waitFor({ timeout: 10000 });
  await ctx.close();
});

await scenario("company + co-owner OTP -> submitted", async () => {
  const { page, ctx } = await phoneCtx();
  await signIn(page, newPhone());
  await page.getByText("Company").first().click(); await page.getByRole("button", { name: "Continue", exact: true }).click();
  await companyDocs(page, "Angkor Fresh Mart");
  await business(page, { name: "Angkor Fresh Mart", vol: "$10,000 – $50,000" });
  await idScan(page, "Keo Vannak");
  await selfie(page);
  await page.getByText("Invite your co-owners").waitFor({ timeout: 15000 });
  await shot(page, "coowners");
  const coPhone = newPhone();
  await page.getByPlaceholder(/Their phone/).fill(coPhone);
  await page.getByRole("button", { name: "Send link" }).click();
  await page.getByText("Link sent").waitFor();
  await page.getByRole("button", { name: "Continue" }).click();
  await shopPhoto(page);
  await submit(page);
  await page.getByText("Almost there").waitFor({ timeout: 10000 });
  const sms = await (await fetch(`${B}/api/sms?phone=${encodeURIComponent("+855" + coPhone.slice(1))}`)).json();
  const link = sms.messages[0].body.match(/\/co\/\S+/)[0];
  // direct API access without the code must be refused
  const tok = link.split("/co/")[1];
  const denied = await fetch(`${B}/api/co/${tok}/complete`, { method: "POST" });
  assert.equal(denied.status, 401);
  const co = await phoneCtx();
  await co.page.goto(link);
  await co.page.getByRole("button", { name: "Start" }).click();
  await co.page.getByText("Enter the code we texted you").waitFor();
  await co.page.getByText("Fill in code").click();
  await co.page.getByRole("button", { name: "Continue", exact: true }).click();
  await co.page.getByText("Scan the front of your ID card").waitFor();
  await badPhotoStops(co.page);
  await idScan(co.page, "Lim Sreymom");
  await selfie(co.page);
  await co.page.getByText("All set to send").waitFor({ timeout: 15000 });
  await co.page.getByRole("button", { name: "Confirm" }).click();
  await co.page.getByText("Thank you!").waitFor();
  await page.getByText("Application submitted").waitFor({ timeout: 15000 });
  await co.ctx.close(); await ctx.close();
});

for (const [name, setup] of [
  ["not a director -> review", async (page) => { await page.getByText("Company").first().click(); await page.getByRole("button", { name: "Continue", exact: true }).click(); await companyDocs(page, "Mekong Trading"); await business(page, { name: "Mekong" }); await idScan(page, "Keo Vannak"); await selfie(page);
      await page.getByText("Invite your co-owners").waitFor({ timeout: 15000 });
      while (await page.getByRole("button", { name: "Send link" }).count()) {
        await page.getByPlaceholder(/Their phone/).first().fill(newPhone());
        const before = await page.getByText("Link sent").count();
        await page.getByRole("button", { name: "Send link" }).first().click();
        await page.waitForFunction((n) => document.body.innerText.split("Link sent").length - 1 > n, before);
      }
      await page.getByRole("button", { name: "Continue" }).click(); }],
  ["edited ID -> review", async (page) => { await page.getByText("Individual seller").click(); await page.getByRole("button", { name: "Continue", exact: true }).click(); await business(page, { name: "Dara Phones" }); await idScan(page, "Sok Dara"); await selfie(page); }],
  ["watchlist -> review", async (page) => { await page.getByText("Individual seller").click(); await page.getByRole("button", { name: "Continue", exact: true }).click(); await business(page, { name: "Bopha Shop" }); await idScan(page, "Nguon Bopha"); await selfie(page); }],
  ["expired patent -> review", async (page) => { await page.getByText("Registered shop").click(); await page.getByRole("button", { name: "Continue", exact: true }).click(); await pickSample(page, "Glow Beauty"); await page.getByRole("button", { name: "Continue" }).click(); await page.getByRole("button", { name: /Yes, that/ }).click(); await business(page, { name: "Glow" }); await idScan(page, "Chan Sophea"); await selfie(page); }],
]) {
  await scenario(name, async () => {
    const { page, ctx } = await phoneCtx();
    await signIn(page, newPhone());
    await setup(page);
    await shopPhoto(page);
    await submit(page);
    await page.getByText("Application submitted").waitFor({ timeout: 10000 });
    await ctx.close();
  });
}

await scenario("resume + back-nav skips finished steps", async () => {
  const phone = newPhone();
  let { page, ctx } = await phoneCtx();
  await signIn(page, phone);
  await page.getByText("Individual seller").click(); await page.getByRole("button", { name: "Continue", exact: true }).click();
  await business(page, { name: "Resume Test" });
  await idScan(page, "Chan Sophea");
  await page.getByText("quick selfie").waitFor();
  await page.getByRole("button", { name: "Save & exit" }).click();
  await page.getByRole("button", { name: "Get started" }).waitFor();
  await ctx.close();
  ({ page, ctx } = await phoneCtx());
  await signIn(page, phone);
  await page.getByText("quick selfie").waitFor();
  await selfie(page);
  await page.getByText("Take a photo of your shop").waitFor({ timeout: 15000 });
  // go back twice to the ID scan, rescan, and expect to jump straight to the shop photo
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByText("quick selfie").waitFor();
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByText("Already done").waitFor();
  await page.getByRole("button", { name: "Back" }).click();
  // Back lands on the last business question, not the first
  await page.getByText("Where is the shop?").waitFor();
  await page.getByRole("button", { name: "Continue" }).click();
  // ID and selfie are done: jump straight to the shop photo
  await page.getByText("Take a photo of your shop").waitFor({ timeout: 8000 });
  await shopPhoto(page);
  // change from review returns to review
  await page.getByText("Check and submit").waitFor();
  await page.getByRole("button", { name: "Change" }).nth(1).click();
  await business(page, { name: "Resume Test 2" });
  await page.getByText("Check and submit").waitFor();
  await page.getByText("Resume Test 2").waitFor();
  await ctx.close();
});

await scenario("unreadable photo -> type details", async () => {
  const { page, ctx } = await phoneCtx();
  await signIn(page, newPhone());
  await page.getByText("Individual seller").click(); await page.getByRole("button", { name: "Continue", exact: true }).click();
  await business(page, { name: "Manual Test" });
  await page.getByText("Scan the front of your ID card").waitFor();
  // A street photo is not a card, and a file we can't open can't be checked: both need another photo
  await badPhotoStops(page);
  await badPhotoStops(page, { name: "photo.heic", mimeType: "image/heic", buffer: Buffer.from("not a photo") }, "We couldn't open this photo");
  // Clear, but nothing on it we can read: type the details
  await page.locator('input[type="file"]').first().setInputFiles(clearPhoto("moc-golden-lotus.png"));
  await page.getByText("Photo looks clear").waitFor({ timeout: 30000 });
  const inputs = page.locator("input:not([type=file])");
  await inputs.nth(0).fill("Heng Dara");
  await inputs.nth(1).fill("123456789");
  await page.getByRole("button", { name: "Save details" }).click();
  await page.getByText("quick selfie").waitFor();
  await ctx.close();
});

await scenario("no HTTPS fallback (camera app + no location)", async () => {
  const ip = (await import("node:os")).networkInterfaces();
  const addr = Object.values(ip).flat().find((x) => x.family === "IPv4" && !x.internal).address;
  const { page, ctx } = await phoneCtx(B.replace("localhost", addr));
  await signIn(page, newPhone());
  await page.getByText("Individual seller").click(); await page.getByRole("button", { name: "Continue", exact: true }).click();
  await business(page, { name: "Insecure Test" });
  await page.getByText("Scan the front of your ID card").waitFor();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open camera" }).click()]);
  await chooser.setFiles(new URL("../public/samples/", import.meta.url).pathname + "id-chan-sophea.png");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByText("quick selfie").waitFor();
  await page.getByText("Live camera isn't available here").waitFor();
  const [ch2] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Take a selfie" }).click()]);
  await ch2.setFiles(new URL("../public/samples/", import.meta.url).pathname + "selfie-sample.jpg");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByText("Take a photo of your shop").waitFor({ timeout: 10000 });
  await page.getByText(/HTTPS|unavailable|denied/).waitFor();
  await shot(page, "insecure-shop");
  await pickSample(page, "Sample shop photo");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await submit(page);
  await page.getByText("Application submitted").waitFor();
  await ctx.close();
});

await scenario("company not in registry: add co-owners yourself", async () => {
  const { page, ctx } = await phoneCtx();
  await signIn(page, newPhone());
  await page.getByText("Company").first().click(); await page.getByRole("button", { name: "Continue", exact: true }).click();
  // Certificates we can't read automatically: type them, with a number the registry doesn't know
  for (const [title, reg] of [["Your MOC certificate", "00099999"], ["Now your patent tax certificate", null]]) {
    await page.getByText(title).waitFor();
    await badPhotoStops(page);
    await page.locator('input[type="file"]').first().setInputFiles(clearPhoto(reg ? "moc-golden-lotus.png" : "patent-golden-lotus.png"));
    await page.getByLabel("Business name").fill("Sunrise Trading Co., Ltd");
    if (reg) await page.getByLabel("Registration number").fill(reg);
    await page.getByRole("button", { name: /Save details|Looks right/ }).click();
    await page.getByRole("button", { name: /^(Next|Continue)$/ }).first().click();
  }
  await page.getByRole("button", { name: "Continue", exact: true }).click(); // summary
  await page.getByRole("button", { name: /Yes, that/ }).click();
  await business(page, { name: "Sunrise Trading" });
  await idScan(page, "Keo Vannak");
  await selfie(page);
  await page.getByText("Who else owns the company?").waitFor({ timeout: 15000 });
  const cont = page.getByRole("button", { name: "Continue", exact: true });
  assert.equal(await cont.isDisabled(), true);
  // shares are checked
  // the applicant can't add themselves, whichever way round the name is typed
  await page.getByLabel("Full name (as on their ID)").fill("vannak keo");
  await page.getByLabel("Share (%)").fill("25");
  await page.getByLabel("Their phone").fill(newPhone());
  await page.getByRole("button", { name: "Send link" }).click();
  await page.getByText(/is the name on the ID you scanned/).waitFor();
  await page.getByLabel("Full name (as on their ID)").fill("Lim Sreymom");
  await page.getByLabel("Share (%)").fill("20");
  await page.getByLabel("Their phone").fill(newPhone());
  await page.getByRole("button", { name: "Send link" }).click();
  await page.getByText(/25 and 100/).waitFor();
  await page.getByLabel("Share (%)").fill("40");
  await page.getByRole("button", { name: "Send link" }).click();
  await page.getByText("Waiting for them").waitFor();
  await page.getByText("Copy link").waitFor();
  await shot(page, "coowners-declared");
  await page.getByLabel("Full name (as on their ID)").fill("Chan Sophea");
  await page.getByLabel("Share (%)").fill("70");
  await page.getByLabel("Their phone").fill(newPhone());
  await page.getByRole("button", { name: "Send link" }).click();
  await page.getByText(/add up to 110%/).waitFor();
  await cont.click();
  await shopPhoto(page);
  await submit(page);
  await page.getByText("Application submitted").waitFor({ timeout: 10000 });
  await ctx.close();
});

await scenario("ops: assign, override needs reason, ask for extra doc, merchant sends it", async () => {
  // a fresh flagged case
  const phone = newPhone();
  const m = await phoneCtx();
  await signIn(m.page, phone);
  await m.page.getByText("Individual seller").click(); await m.page.getByRole("button", { name: "Continue", exact: true }).click();
  await business(m.page, { name: "Override Test" });
  await idScan(m.page, "Sok Dara");
  await selfie(m.page);
  await shopPhoto(m.page);
  await submit(m.page);
  await m.page.getByText("Application submitted").waitFor();

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, baseURL: B });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push("ops: " + e.message));
  await page.goto("/ops");
  // wrong password shows an error
  await page.getByLabel("Username").fill("sokny");
  await page.getByLabel("Password").fill("wrong");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByText("Wrong username or password").waitFor();
  await page.getByLabel("Password").fill(OPS_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByText("Override Test").first().click();
  await page.getByText("What needs a look").waitFor();
  await page.getByRole("button", { name: "Assign to me" }).click();
  await page.getByText("Assigned to you").waitFor();
  await page.getByRole("button", { name: "Approve" }).click();
  assert.equal(await page.getByRole("button", { name: "Approve" }).last().isDisabled(), true);
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Ask for more info" }).click();
  await page.getByLabel(/An extra document/).check();
  await page.getByLabel("ID scan").check();
  await page.locator("textarea").fill("Please send a photo of the back of your ID, and rescan the front.");
  await page.getByRole("button", { name: "Send request" }).click();
  await page.getByText("Waiting on merchant").first().waitFor();
  await shot(page, "ops-case");

  await m.page.getByText("We need one more thing").waitFor({ timeout: 15000 });
  await m.page.getByRole("button", { name: /Extra document/ }).click();
  await pickSample(m.page, "Sample shop photo").catch(() => {});
  await m.page.locator('input[type="file"]').first().setInputFiles(new URL("../public/samples/", import.meta.url).pathname + "shop-sample.jpg");
  await m.page.getByText("✓ Done").waitFor();
  await m.page.getByRole("button", { name: /^ID scan/ }).click();
  await idScan(m.page, "Chan Sophea");
  await m.page.getByText("✓ Done").nth(1).waitFor();
  await m.page.getByRole("button", { name: "Send to the bank" }).click();
  await m.page.getByText("Application submitted").waitFor();

  await page.getByText("Needs review").first().waitFor({ timeout: 15000 });
  await page.getByText("Extra documents from the merchant").waitFor();
  await page.getByRole("button", { name: "Approve" }).click();
  await page.locator("textarea").fill("ID rescanned and back of ID checked; looks fine.");
  await page.getByRole("button", { name: "Approve" }).last().click();
  await page.getByText("Decided by Sokny").waitFor();
  await m.page.getByText("You're ready to take payments").waitFor({ timeout: 15000 });
  await ctx.close(); await m.ctx.close();
});

console.log(results.join("\n"));
console.log(errors.length ? "ERRORS:\n" + [...new Set(errors)].join("\n") : "no page errors");
await browser.close();
