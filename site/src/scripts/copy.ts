for (const button of document.querySelectorAll<HTMLButtonElement>("[data-copy]")) {
  const label = button.querySelector("[role=status]");
  const idle = label?.textContent ?? "";
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copy ?? "");
      button.dataset.copied = "true";
      if (label) label.textContent = "Copied";
    } catch {
      if (label) label.textContent = "Couldn't copy. Select the command and copy it yourself.";
      const code = button.previousElementSibling;
      if (code) getSelection()?.selectAllChildren(code);
    }
    setTimeout(() => {
      delete button.dataset.copied;
      if (label) label.textContent = idle;
    }, 2400);
  });
}
