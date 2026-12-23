import { expect, test } from "@playwright/test";

test("polls for new versions, shows each update once and stops on cleanup", async ({ page, baseURL }) => {
  const versions = ["deploy-1", "deploy-1", "deploy-2", "deploy-2", "deploy-3"];
  let requests = 0;
  await page.route(new URL("/version.json", baseURL).href, (route) => {
    const deployId = versions[requests++] ?? "deploy-3";
    return route.fulfill({ json: { deployId } });
  });

  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(60_000);
  await page.goto("/version.html");

  // Advance one poll at a time; a new request means the previous poll has finished.
  const pollUntil = (count) => expect.poll(async () => {
    if (requests < count) await page.clock.runFor(100);
    return requests;
  }).toBe(count);

  const banner = page.locator("#banner");
  const messages = banner.locator("p");
  await pollUntil(2);
  await expect(banner).toBeHidden();
  await expect(messages).toHaveCount(0);

  await pollUntil(3);
  await expect(banner).toBeVisible();
  await expect(messages).toHaveText(["Update from deploy-1 to deploy-2"]);

  // A second distinct update proves the duplicate response was processed, not just sent.
  await pollUntil(5);
  await expect(messages).toHaveText([
    "Update from deploy-1 to deploy-2",
    "Update from deploy-1 to deploy-3",
  ]);

  await page.getByRole("button", { name: "Stop polling" }).click();
  await page.clock.runFor(500);
  // Drain network events with a real request to the same origin before checking the count.
  await page.evaluate(async () => { await fetch(location.pathname, { method: "HEAD" }); });
  expect(requests).toBe(5);
});
