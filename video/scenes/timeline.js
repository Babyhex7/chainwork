// window.T is injected by the recorder: { words: [{w,t}], duration, lead }.
// at("word", n) -> seconds (scene time) of the n-th occurrence of that word in the narration.
window.at = (word, n = 1) => {
  const T = window.T || { words: [], lead: 0 };
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9$%-]/g, "");
  let seen = 0;
  for (const x of T.words) if (norm(x.w) === norm(word) && ++seen === n) return x.t + T.lead;
  console.warn("word not found", word);
  return 0;
};
window.vo = () => (window.T ? window.T.duration + window.T.lead : 10);
const queue = [];
window.cue = (t, fn) => queue.push([t, fn]);
window.on = (sel) => document.querySelectorAll(sel).forEach((e) => e.classList.add("on"));
window.off = (sel) => document.querySelectorAll(sel).forEach((e) => e.classList.remove("on"));
window.__go = () => queue.forEach(([t, fn]) => setTimeout(fn, Math.max(0, t * 1000)));
