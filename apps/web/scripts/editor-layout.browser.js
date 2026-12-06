// Start the Web app with pnpm --filter @markra/web dev.
// Open it in a fresh Chromium session at 1280x800 and run:
// agent-browser eval --stdin < apps/web/scripts/editor-layout.browser.js
(async () => {
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const results = [];
  async function check(name, run) {
    try {
      await run();
      results.push({ name, passed: true });
    } catch (error) {
      results.push({ name, passed: false, error: error.message });
    }
  }
  async function waitFor(read) {
    for (let frame = 0; frame < 120; frame++) {
      const value = read();
      if (value) return value;
      await new Promise(requestAnimationFrame);
    }
    throw new Error("The expected editor state did not appear.");
  }
  const query = (selector) => document.querySelector(selector);
  const mode = '[aria-label^="Editor view mode:"]';
  for (let attempt = 0; attempt < 2; attempt++) {
    const button = await waitFor(() => query(mode));
    if (button.ariaLabel.endsWith("Preview + Source")) break;
    const label = button.ariaLabel;
    button.click();
    await waitFor(() => query(mode)?.ariaLabel !== label && query(mode));
  }
  const split = await waitFor(() => query(".editor-split-surface"));
  const divider = query(".editor-split-resizer");
  const content = await waitFor(() => query('[aria-label="Markdown source"] .cm-line')?.parentElement);
  const sourceText = () => Array.from(content.querySelectorAll(".cm-line"), (line) => line.textContent).join("\n");
  const original = await waitFor(() => sourceText().includes("# Welcome to Markra") && sourceText());
  const size = (width) => {
    split.parentElement.style.width = `${width}px`;
  };
  const key = (name) => divider.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));

  await check("split divider moves from its rendered position", async () => {
    size(1000);
    key("End");
    await waitFor(() => divider.getAttribute("aria-valuenow") === "75");
    size(544);
    const start = divider.getBoundingClientRect();
    assert(start.width > 0, "Expected horizontal split at 544px.");
    const clientX = start.left + start.width / 2;
    // Synthetic pointer events have no active browser pointer to capture.
    const capturePointer = divider.setPointerCapture;
    divider.setPointerCapture = () => {};
    try {
      divider.dispatchEvent(new PointerEvent("pointerdown", { clientX, bubbles: true, pointerId: 1 }));
      window.dispatchEvent(new PointerEvent("pointermove", { clientX: clientX - 16, pointerId: 1 }));
      window.dispatchEvent(new PointerEvent("pointerup", { pointerId: 1 }));
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    } finally {
      divider.setPointerCapture = capturePointer;
    }
    const travel = start.left - divider.getBoundingClientRect().left;
    assert(travel >= 12 && travel <= 20, `Expected to move about 16px, moved ${travel}px.`);
  });

  await check("split divider shows keyboard focus and responds to arrow keys", async () => {
    key("End");
    await waitFor(() => divider.getAttribute("aria-valuenow") === "75");
    divider.blur();
    const indicator = divider.firstElementChild;
    const defaultColor = getComputedStyle(indicator).backgroundColor;
    divider.focus();
    assert(document.activeElement === divider, "The divider did not receive focus.");
    await waitFor(() => getComputedStyle(indicator).backgroundColor !== defaultColor);
    const start = divider.getBoundingClientRect().left;
    key("ArrowLeft");
    await waitFor(() => divider.getBoundingClientRect().left < start);
  });

  await check("themed narrow preview keeps block tools clickable and Markdown intact", async () => {
    size(520);
    assert(getComputedStyle(divider).display === "none", "Expected stacked split at 520px.");
    const theme = document.createElement("style");
    theme.textContent = ".markdown-paper { padding-inline: 24px; }";
    document.head.append(theme);
    try {
      const heading = await waitFor(() => query(".markdown-paper .markra-heading-toggle-heading"));
      const add = heading.querySelector(".markra-block-add-button");
      const drag = heading.querySelector(".markra-block-drag-handle");
      const foldSelector = ".markra-heading-toggle-button";
      const hit = (button) => {
        const box = button.getBoundingClientRect();
        return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.closest("button");
      };
      add.focus();
      for (const button of [add, drag, heading.querySelector(foldSelector)]) {
        assert(hit(button) === button, `${button.ariaLabel} is not clickable.`);
      }
      hit(heading.querySelector(foldSelector)).click();
      await waitFor(() => heading.querySelector(`${foldSelector}[aria-expanded="false"]`));
      assert(sourceText() === original, "Folding changed the Markdown source.");
      hit(heading.querySelector(foldSelector)).click();
      await waitFor(() => heading.querySelector(`${foldSelector}[aria-expanded="true"]`));
      assert(sourceText() === original, "Unfolding changed the Markdown source.");
    } finally {
      theme.remove();
    }
  });
  if (results.some((result) => !result.passed)) {
    throw new Error(JSON.stringify(results));
  }
  return results;
})()
