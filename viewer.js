"use strict";

const stage = document.getElementById("stage");
const canvas = document.getElementById("pdfCanvas");
const context = canvas.getContext("2d");
const status = document.getElementById("status");
const pageIndicator = document.getElementById("info");
const previousButton = document.getElementById("prev");
const nextButton = document.getElementById("next");
const pdfjs = window.pdfjsLib;

let pdfDocument = null;
let totalPages = 0;
let currentPage = 0;
let renderTask = null;
let renderRequest = 0;

function updateControls() {
  pageIndicator.textContent = `${currentPage} / ${totalPages}`;
  previousButton.disabled = currentPage <= 1;
  nextButton.disabled = currentPage >= totalPages;
}

async function renderPage(pageNumber) {
  if (!pdfDocument || pageNumber < 1 || pageNumber > totalPages) {
    return;
  }

  const request = ++renderRequest;
  if (renderTask) {
    renderTask.cancel();
    renderTask = null;
  }

  currentPage = pageNumber;
  updateControls();
  canvas.hidden = true;
  status.hidden = false;
  status.textContent = "Loading page…";

  let page;
  let task;
  try {
    page = await pdfDocument.getPage(pageNumber);
    if (request !== renderRequest) {
      page.cleanup();
      return;
    }

    const naturalViewport = page.getViewport({ scale: 1 });
    const availableWidth = Math.max(1, stage.clientWidth - 32);
    const availableHeight = Math.max(1, stage.clientHeight - 32);
    const scale = Math.min(
      availableWidth / naturalViewport.width,
      availableHeight / naturalViewport.height
    );
    const viewport = page.getViewport({ scale });
    const outputScale = window.devicePixelRatio || 1;

    canvas.width = Math.floor(viewport.width * outputScale);
    canvas.height = Math.floor(viewport.height * outputScale);
    canvas.style.width = `${Math.floor(viewport.width)}px`;
    canvas.style.height = `${Math.floor(viewport.height)}px`;

    task = page.render({
      canvasContext: context,
      viewport,
      transform: outputScale === 1 ? null : [outputScale, 0, 0, outputScale, 0, 0],
    });
    renderTask = task;
    await task.promise;

    if (request === renderRequest) {
      canvas.hidden = false;
      status.hidden = true;
    }
    page.cleanup();
    if (renderTask === task) {
      renderTask = null;
    }
  } catch (error) {
    if (page) {
      page.cleanup();
    }
    if (renderTask === task) {
      renderTask = null;
    }
    if (error?.name === "RenderingCancelledException") {
      return;
    }
    if (request === renderRequest) {
      status.textContent = error instanceof Error ? error.message : "Could not render this page.";
    }
  }
}

async function initializeViewer() {
  try {
    if (!pdfjs) {
      throw new Error("PDF.js could not be loaded from the CDN.");
    }

    pdfjs.GlobalWorkerOptions.workerSrc =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    const loadingTask = pdfjs.getDocument("pdf/document.pdf");
    pdfDocument = await loadingTask.promise;
    totalPages = pdfDocument.numPages;
    currentPage = 1;
    updateControls();
    await renderPage(currentPage);
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : "Could not load the PDF.";
    updateControls();
  }
}

previousButton.addEventListener("click", () => renderPage(currentPage - 1));
nextButton.addEventListener("click", () => renderPage(currentPage + 1));

window.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey) {
    if (["+", "-", "=", "0", "s", "p"].includes(event.key.toLowerCase())) {
      event.preventDefault();
    }
    return;
  }

  if (event.key === "ArrowLeft") {
    event.preventDefault();
    renderPage(currentPage - 1);
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    renderPage(currentPage + 1);
  }
});

document.addEventListener("contextmenu", (event) => event.preventDefault());
document.addEventListener(
  "wheel",
  (event) => {
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
    }
  },
  { passive: false }
);

window.addEventListener("resize", () => renderPage(currentPage));

initializeViewer();
