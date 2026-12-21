const { chromium } = require("playwright");
const assert = require("node:assert/strict"),
  fs = require("node:fs");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.LOCAL_CHROME || undefined,
    args: ["--no-sandbox"],
  });
  try {
    for (const width of [320, 768, 1440]) {
      const p = await browser.newPage({ viewport: { width, height: 850 } });
      p.setDefaultTimeout(5000);
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("dialog", (d) => d.accept());
      const download = async (selector) => {
        const [f] = await Promise.all([p.waitForEvent("download"), p.click(selector)]);
        return fs.readFileSync(await f.path());
      };
      const fixture = (name, buffer) => ({ name, mimeType: "application/octet-stream", buffer });
      const fits = async () =>
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const base = "http://127.0.0.1:8921/";
      await p.goto(process.env.LAB_URL || base);
      await fits();

      assert.equal(await p.innerText("#countErrors"), "3 to review");
      assert(await p.isHidden("#quality"));
      await p.click("#csvMode");
      assert(await p.isHidden("#transferBatch"));
      assert.equal(await p.locator("#issues li").count(), 3);
      assert(await p.isDisabled("#append"));
      await p.click("#clean");
      assert.match(await p.innerText("#quality"), /4 of 4 valid/);
      assert(await p.isHidden("#countErrors"));
      await p.click("#gridMode");
      assert(await p.isDisabled("#transferBatch"));
      assert(await p.isHidden("#append"));
      await p.click("#csvMode");
      await p.fill("#batchText", "bad,header\n1,2");
      await p.click("#checkBatch");
      assert(await p.isDisabled("#append"));
      assert.equal(await p.locator("#pick option").count(), 0);
      await p.click("#clean");
      await p.click("#append");
      assert.equal(await p.locator("#pick option").count(), 4);
      await p.click("#checkBatch");
      assert.equal(await p.locator("#issues li").count(), 4);
      await p.click("#example");
      assert.equal(await p.innerText("#steps"), "Move to review");
      await p.click("#steps button");
      await p.fill("[name=actor]", "Tech B");
      await p.fill("[name=note]", "Found the reference");
      await p.click("#entry button");
      assert.match(await p.innerText("#state"), /REVIEW/);
      const pack = await download("#handoff");
      assert.equal(JSON.parse(pack).events.length, 3);
      if (process.env.CHECK_SQLITE) {
        const r = require("node:child_process").execFileSync(
          "python",
          [
            "-c",
            "import json,sys;from import_register import transfer;print(json.dumps(transfer(json.load(sys.stdin))))",
          ],
          { input: pack },
        );
        assert.equal(JSON.parse(r).samples["QC-1"], "review");
      }
      await fits();
      assert.deepEqual(errors, []);
      await p.close();
      console.log(width, "passed");
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
