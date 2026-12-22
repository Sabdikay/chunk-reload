import { installChunkReload } from "chunk-reload";

installChunkReload();

const output = document.querySelector("output");
import("./lazy.js").then(
  (chunk) => {
    // When Vite's preload error is prevented, the tab is about to reload.
    if (chunk) output.textContent = chunk.message;
  },
  () => { output.textContent = "Chunk could not load"; },
);
