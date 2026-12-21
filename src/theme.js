(() => {
  const key = "whydrs-duna-theme";
  const normalize = (value) => value === "light" || value === "dark" ? value : "system";
  const apply = (theme) => {
    if (theme === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
  };

  let theme = "system";
  try {
    theme = normalize(localStorage.getItem(key));
  } catch {
    // A storage restriction should not prevent the page from rendering.
  }
  apply(theme);

  document.addEventListener("DOMContentLoaded", () => {
    const select = document.getElementById("portal-theme");
    if (!select) return;
    select.value = theme;
    select.closest("label").hidden = false;
    select.addEventListener("change", () => {
      theme = normalize(select.value);
      apply(theme);
      try {
        if (theme === "system") localStorage.removeItem(key);
        else localStorage.setItem(key, theme);
      } catch {
        // The setting remains usable for the current page.
      }
    });
  }, { once: true });
})();
