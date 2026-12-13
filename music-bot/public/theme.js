// sets the colour theme before first paint (no flash)
(function () {
  var t;
  try {
    t = localStorage.theme;
  } catch (e) {}
  if (t !== "dark" && t !== "light")
    t = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  document.documentElement.dataset.theme = t;
})();
