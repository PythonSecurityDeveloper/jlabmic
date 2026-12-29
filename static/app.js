// Open Lid loader — concatenates split sources (GitHub push size limit workaround)
(async () => {
  try {
    const [a, b] = await Promise.all([
      fetch(new URL("./app.part1.js", import.meta.url)).then((r) => {
        if (!r.ok) throw new Error("part1 " + r.status);
        return r.text();
      }),
      fetch(new URL("./app.part2.js", import.meta.url)).then((r) => {
        if (!r.ok) throw new Error("part2 " + r.status);
        return r.text();
      }),
    ]);
    const s = document.createElement("script");
    s.textContent = a + "\n" + b;
    document.body.appendChild(s);
  } catch (err) {
    console.error(err);
    const el = document.getElementById("error");
    if (el) {
      el.textContent = "Failed to load app: " + (err && err.message ? err.message : err);
      el.classList.remove("hidden");
    }
  }
})();
