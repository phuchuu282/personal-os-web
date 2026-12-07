// Set the theme before the first paint; src/App.tsx takes over later.
try {
  document.documentElement.classList.toggle(
    "light",
    localStorage.getItem("personal-os:theme") === "light",
  );
} catch {
  // Without readable settings the dark theme is fine.
}
