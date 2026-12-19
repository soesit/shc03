const SCRAPBOOK_PHOTOS = [
  { id: "photo-01", caption: "The beginning", date: "September 28, 2026", layout: "layout-1" },
  { id: "photo-02", caption: "A favorite afternoon", date: "October 4, 2026", layout: "layout-2" },
  { id: "photo-03", caption: "Just us", date: "October 11, 2026", layout: "layout-3" },
  { id: "photo-04", caption: "One of those days", date: "October 18, 2026", layout: "layout-4" },
  { id: "photo-05", caption: "Laughing again", date: "October 25, 2026", layout: "layout-5" },
  { id: "photo-06", caption: "Somewhere lovely", date: "November 1, 2026", layout: "layout-6" },
  { id: "photo-07", caption: "A quiet moment", date: "November 8, 2026", layout: "layout-7" },
  { id: "photo-08", caption: "Our little adventure", date: "November 15, 2026", layout: "layout-8" },
  { id: "photo-09", caption: "Sunset together", date: "November 22, 2026", layout: "layout-9" },
  { id: "photo-10", caption: "A day to remember", date: "November 29, 2026", layout: "layout-10" },
  { id: "photo-11", caption: "Smiling for you", date: "December 6, 2026", layout: "layout-11" },
  { id: "photo-12", caption: "The long way home", date: "December 13, 2026", layout: "layout-12" },
  { id: "photo-13", caption: "Coffee and everything", date: "December 20, 2026", layout: "layout-13" },
  { id: "photo-14", caption: "Little joys", date: "December 27, 2026", layout: "layout-14" },
  { id: "photo-15", caption: "Cold hands, warm hearts", date: "January 3, 2027", layout: "layout-15" },
  { id: "photo-16", caption: "Still my favorite", date: "January 10, 2027", layout: "layout-16" },
  { id: "photo-17", caption: "The next chapter", date: "January 17, 2027", layout: "layout-17" },
  { id: "photo-18", caption: "Wrapped in pink skies", date: "January 24, 2027", layout: "layout-18" },
  { id: "photo-19", caption: "One more snapshot", date: "January 31, 2027", layout: "layout-19" },
  { id: "photo-20", caption: "Here, together", date: "February 7, 2027", layout: "layout-20" },
];

const PHOTO_BASE_URL = "https://photos.sydneychrome.com";

function photoPlaceholder(number, caption) {
  const text = String(number).padStart(2, "0");
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="900" height="1100" viewBox="0 0 900 1100">
      <rect width="900" height="1100" fill="#dde5d8"/>
      <circle cx="450" cy="430" r="220" fill="#f1ded8"/>
      <circle cx="450" cy="430" r="170" fill="#fffdf7"/>
      <text x="450" y="445" text-anchor="middle" fill="#9a8aad" font-family="Georgia,serif" font-size="84">${text}</text>
      <text x="450" y="760" text-anchor="middle" fill="#637268" font-family="Georgia,serif" font-size="42">${caption}</text>
    </svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function loadScrapbook() {
  const grid = document.querySelector("#gallery-grid");
  const dialog = document.querySelector("#photo-dialog");
  const dialogImage = document.querySelector("#dialog-image");
  const dialogCaption = document.querySelector("#dialog-caption");
  const dialogDate = document.querySelector("#dialog-date");

  SCRAPBOOK_PHOTOS.forEach((photo, index) => {
    const card = document.createElement("article");
    card.className = `scrapbook-card ${photo.layout}`;

    const view = document.createElement("button");
    view.type = "button";
    view.className = "scrapbook-card-view";
    view.setAttribute("aria-label", `Enlarge ${photo.caption}`);

    const image = document.createElement("img");
    image.src = `${PHOTO_BASE_URL}/images/${photo.id}.jpeg`;
    image.alt = photo.caption;
    image.loading = index < 6 ? "eager" : "lazy";
    image.addEventListener("error", () => {
      image.src = photoPlaceholder(index + 1, photo.caption);
    }, { once: true });

    const caption = document.createElement("span");
    caption.className = "scrapbook-card-caption";
    caption.innerHTML = `<h2>${photo.caption}</h2><p>${photo.date}</p>`;
    view.append(image, caption);
    view.addEventListener("click", () => {
      dialogImage.src = image.src;
      dialogImage.alt = photo.caption;
      dialogCaption.textContent = photo.caption;
      dialogDate.textContent = photo.date;
      dialog.showModal();
    });

    card.append(view);
    grid.append(card);
  });

  document.querySelector("#dialog-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
}

loadScrapbook();
