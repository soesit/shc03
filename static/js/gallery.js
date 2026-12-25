const PHOTO_LAYOUTS = [
  "layout-1", "layout-2", "layout-3", "layout-4", "layout-5",
  "layout-6", "layout-7", "layout-8", "layout-9", "layout-10",
  "layout-11", "layout-12", "layout-13", "layout-14", "layout-15",
  "layout-16", "layout-17", "layout-18", "layout-19", "layout-20",
];

const PHOTO_BASE_URL = "https://photos.sydneychrome.com";

/*
 * Curated gallery manifest.
 * Add only the R2 filenames you want shown:
 * {
 *   filename: "IMG_goat2.jpeg",
 *   caption: "The goat adventure",
 *   date: "October 4, 2026",
 *   layout: "layout-1",
 * }
 *
 * Automatic R2 bucket listing remains available in /api/photos, but this
 * scrapbook does not call that API and therefore only shows this array.
 */
const SCRAPBOOK_PHOTOS = [
  { filename: "IMG_zoinks.jpeg", caption: "Assume the Position", date: "", layout: "layout-1" },
  { filename: "IMG_tree_hugger.jpeg", caption: "Big Ole Tree", date: "November 4, 2026", layout: "layout-2" },
  { filename: "IMG_td_dunes.jpeg", caption: "Rainbows Always Seem to Find Us", date: "", layout: "layout-3" },
  { filename: "IMG_tc.jpeg", caption: "Tired, Tussled Hair, a Perfect Day with You", date: "", layout: "layout-4" },
  { filename: "IMG_goat3.jpeg", caption: "Moments Before Disaster", date: "November 11, 2026", layout: "layout-5" },
  { filename: "IMG_naturewalk.jpeg", caption: "Nature Walk and Cool Mushrooms", date: "November 4, 2026", layout: "layout-6" },
  { filename: "IMG_tc_dinner.jpeg", caption: "Compliments to the Chef", date: "", layout: "layout-8" },
  { filename: "IMG_hl_close.jpeg", caption: "Apple of My Eye", date: "Octobe 18, 2026", layout: "layout-9" },
  { filename: "IMG_bigmoney.jpeg", caption: "Winner, Winner, Chicken Dinner!", date: "November 21, 2026", layout: "layout-10" },
  { filename: "IMG_pb1.jpeg", caption: "Practicing Your Hobby Horse", date: "November 21, 2026", layout: "layout-11" },
  { filename: "IMG_sb.jpeg", caption: "''Sweaty High Schoolers''", date: "November 20, 2026", layout: "layout-12" },
  { filename: "IMG_laptop.jpeg", caption: "Nailed the Job Interview", date: "November 18, 2026", layout: "layout-13" },
  { filename: "IMG_pb2.jpeg", caption: "Blowing Out My Back", date: "November 1, 2026", layout: "layout-14" },

];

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

async function loadScrapbook() {
  const grid = document.querySelector("#gallery-grid");
  const count = document.querySelector("#gallery-count");
  const dialog = document.querySelector("#photo-dialog");
  const dialogImage = document.querySelector("#dialog-image");
  const dialogCaption = document.querySelector("#dialog-caption");
  const dialogDate = document.querySelector("#dialog-date");

  const photos = SCRAPBOOK_PHOTOS;

  count.textContent = `${photos.length} little ${photos.length === 1 ? "memory" : "memories"}`;

  photos.forEach((photo, index) => {
    const card = document.createElement("article");
    card.className = `scrapbook-card ${photo.layout || PHOTO_LAYOUTS[index % PHOTO_LAYOUTS.length]}`;

    const view = document.createElement("button");
    view.type = "button";
    view.className = "scrapbook-card-view";
    view.setAttribute("aria-label", `Enlarge ${photo.caption || photo.filename || "photo"}`);

    const image = document.createElement("img");
    image.src = `${PHOTO_BASE_URL}/images/${encodeURIComponent(photo.filename)}`;
    image.alt = photo.caption || photo.filename || "A favorite memory";
    image.loading = index < 6 ? "eager" : "lazy";
    image.addEventListener("error", () => {
      image.src = photoPlaceholder(index + 1, photo.caption || photo.filename || "Photo");
    }, { once: true });

    const caption = document.createElement("span");
    caption.className = "scrapbook-card-caption";
    const title = document.createElement("h2");
    title.textContent = photo.caption || photo.filename || "A little moment";
    const date = document.createElement("p");
    date.textContent = photo.date || "";
    caption.append(title, date);
    view.append(image, caption);

    view.addEventListener("click", () => {
      dialogImage.src = image.src;
      dialogImage.alt = title.textContent;
      dialogCaption.textContent = title.textContent;
      dialogDate.textContent = date.textContent;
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
