(function () {
  "use strict";

  var MAX_HASH_LENGTH = 8192;
  var MAX_COMPRESSED_BYTES = 32768;
  var MAX_DECOMPRESSED_BYTES = 65536;
  var MAX_COLLECTION_BOOKS = 50;
  var PALETTE = [
    "teal", "slate", "ochre", "olive", "sky", "stone",
    "iris", "pine", "rose", "plum", "clay", "sage"
  ];
  var PALETTE_SET = new Set(PALETTE);

  var isEs = (document.documentElement.lang || "").toLowerCase().indexOf("es") === 0;

  var COPY = isEs ? {
    landingHref: "/es/quiet-spine/",
    landingLabel: "Conoce Quiet Spine",
    sharedBookLabel: "Libro compartido en Quiet Spine",
    sharedCollectionLabel: "Colección compartida en Quiet Spine",
    formats: {
      h: "Tapa dura",
      p: "Tapa blanda",
      e: "Ebook",
      a: "Audiolibro"
    },
    fields: {
      format: "Formato",
      pages: "Páginas",
      year: "Año",
      language: "Idioma",
      series: "Saga",
      isbn: "ISBN"
    },
    pagesValue: function (n) { return n === 1 ? "1 página" : n + " páginas"; },
    booksCount: function (n) { return n === 1 ? "1 libro" : n + " libros"; },
    emptyTitle: "Enlace compartido de Quiet Spine",
    emptyBody: "Esta página muestra libros o colecciones compartidos desde Quiet Spine. Si alguien te ha enviado un enlace, ábrelo completo para ver los detalles aquí o importarlo en la app.",
    unsupportedTitle: "Enlace de una versión más reciente",
    unsupportedBody: "Este enlace se creó con una versión más reciente de Quiet Spine. Actualiza la app para abrirlo.",
    invalidTitle: "No se ha podido abrir este enlace",
    invalidBody: "El enlace parece incompleto o dañado. Pide a quien te lo envió que vuelva a compartirlo desde Quiet Spine.",
    browserUnsupportedBody: "Tu navegador no puede descomprimir este enlace de colección. Si tienes Quiet Spine instalado, ábrelo directamente en la app.",
    localPrivacy: "Este enlace se procesa localmente en tu navegador. Los datos del libro o la colección viajan en el fragmento de la dirección y nunca se envían al servidor.",
    installedNote: "Si ya tienes Quiet Spine instalado en tu teléfono, abrir este enlace lo importa en un toque sin incluir notas privadas ni registros de lectura.",
    appStorePill: "App Store · Próximamente",
    googlePlayPill: "Google Play · Próximamente"
  } : {
    landingHref: "/quiet-spine/",
    landingLabel: "Learn about Quiet Spine",
    sharedBookLabel: "Shared book in Quiet Spine",
    sharedCollectionLabel: "Shared collection in Quiet Spine",
    formats: {
      h: "Hardcover",
      p: "Paperback",
      e: "Ebook",
      a: "Audiobook"
    },
    fields: {
      format: "Format",
      pages: "Pages",
      year: "Year",
      language: "Language",
      series: "Series",
      isbn: "ISBN"
    },
    pagesValue: function (n) { return n === 1 ? "1 page" : n + " pages"; },
    booksCount: function (n) { return n === 1 ? "1 book" : n + " books"; },
    emptyTitle: "Quiet Spine shared link",
    emptyBody: "This page previews books or collections shared from Quiet Spine. If someone sent you a link, open the full link to view it here or import it into the app.",
    unsupportedTitle: "Newer link version",
    unsupportedBody: "This link was created with a newer version of Quiet Spine. Update the app to open it.",
    invalidTitle: "This link couldn’t be opened",
    invalidBody: "The link looks incomplete or damaged. Ask the person who sent it to share it again from Quiet Spine.",
    browserUnsupportedBody: "Your browser can’t decompress this collection link. If you have Quiet Spine installed, open it directly in the app.",
    localPrivacy: "This link is decoded locally in your browser. The book or collection details live in the URL fragment and are never sent to a server.",
    installedNote: "If you already have Quiet Spine on your phone, opening this link imports it in one tap — without private notes or reading logs.",
    appStorePill: "App Store · Coming soon",
    googlePlayPill: "Google Play · Coming soon"
  };

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (text !== undefined && text !== null) {
      node.textContent = String(text);
    }
    return node;
  }

  function sanitizeText(value, maxLength) {
    if (typeof value !== "string") {
      return "";
    }
    var cleaned = value.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
    if (maxLength && cleaned.length > maxLength) {
      cleaned = cleaned.slice(0, maxLength).trim();
    }
    return cleaned;
  }

  function foldKey(value) {
    return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  }

  function fnv1a32(text) {
    var bytes = new TextEncoder().encode(text);
    var hash = 2166136261;
    for (var i = 0; i < bytes.length; i++) {
      hash ^= bytes[i];
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    return hash >>> 0;
  }

  function resolveColorToken(token, title) {
    var normalized = sanitizeText(token, 24).toLowerCase();
    if (PALETTE_SET.has(normalized)) {
      return normalized;
    }
    return PALETTE[fnv1a32(title) % PALETTE.length];
  }

  function parsePositiveInt(value) {
    if (typeof value === "number") {
      return Number.isInteger(value) && value > 0 ? value : null;
    }
    if (typeof value === "string" && /^\d+$/.test(value.trim())) {
      var parsed = parseInt(value.trim(), 10);
      return parsed > 0 ? parsed : null;
    }
    return null;
  }

  function parsePublicationYear(value) {
    var parsed = parsePositiveInt(value);
    if (!parsed) {
      return null;
    }
    var maxYear = new Date().getFullYear() + 2;
    return parsed >= 1 && parsed <= maxYear ? parsed : null;
  }

  function normalizeIsbn(value) {
    var cleaned = sanitizeText(value, 32).replace(/[-\s]/g, "").toUpperCase();
    if (/^\d{13}$/.test(cleaned) || /^\d{9}[\dX]$/.test(cleaned)) {
      return cleaned;
    }
    return "";
  }

  function formatLanguage(code) {
    var cleaned = sanitizeText(code, 32);
    if (!cleaned) {
      return "";
    }
    try {
      if (typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function") {
        var display = new Intl.DisplayNames([isEs ? "es" : "en"], { type: "language" });
        var label = display.of(cleaned);
        if (label) {
          return label.charAt(0).toUpperCase() + label.slice(1);
        }
      }
    } catch (_err) {
      return cleaned;
    }
    return cleaned;
  }

  function normalizeList(rawItems, maxItems, maxItemLen, dedupe) {
    var out = [];
    var seen = new Set();
    if (!Array.isArray(rawItems)) {
      return out;
    }
    for (var i = 0; i < rawItems.length && out.length < maxItems; i++) {
      var item = sanitizeText(rawItems[i], maxItemLen);
      if (!item) {
        continue;
      }
      if (dedupe) {
        var key = foldKey(item);
        if (seen.has(key)) {
          continue;
        }
        seen.add(key);
      }
      out.push(item);
    }
    return out;
  }

  function normalizeBook(raw) {
    if (!raw || typeof raw !== "object") {
      return null;
    }
    var title = sanitizeText(raw.t, 300);
    if (!title) {
      return null;
    }
    var formatCode = sanitizeText(raw.f, 4).toLowerCase();
    var format = COPY.formats[formatCode] ? formatCode : "p";
    var seriesNumber = sanitizeText(raw.sn !== undefined ? String(raw.sn) : (raw.n !== undefined ? String(raw.n) : ""), 24);
    if (seriesNumber && !/^\d+(\.\d+)?$/.test(seriesNumber)) {
      seriesNumber = "";
    }
    return {
      title: title,
      authors: normalizeList(raw.a, 10, 150, false),
      isbn: normalizeIsbn(raw.i),
      pages: parsePositiveInt(raw.p),
      year: parsePublicationYear(raw.y),
      language: formatLanguage(raw.l),
      format: format,
      series: sanitizeText(raw.s, 150),
      seriesNumber: seriesNumber,
      genres: normalizeList(raw.g, 20, 60, true),
      color: resolveColorToken(raw.c, title)
    };
  }

  function decodeBase64Url(input) {
    if (!/^[A-Za-z0-9_-]+$/.test(input)) {
      throw new Error("invalid");
    }
    var base64 = input.replace(/-/g, "+").replace(/_/g, "/");
    var pad = base64.length % 4;
    if (pad === 1) {
      throw new Error("invalid");
    }
    if (pad > 0) {
      base64 += "====".slice(pad);
    }
    var binary = atob(base64);
    if (binary.length > MAX_COMPRESSED_BYTES) {
      throw new Error("invalid");
    }
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  async function decompressDeflateRaw(bytes) {
    if (typeof DecompressionStream !== "function") {
      throw new Error("browser_unsupported");
    }
    var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    var reader = stream.getReader();
    var chunks = [];
    var total = 0;
    while (true) {
      var step = await reader.read();
      if (step.done) {
        break;
      }
      total += step.value.byteLength;
      if (total > MAX_DECOMPRESSED_BYTES) {
        await reader.cancel();
        throw new Error("invalid");
      }
      chunks.push(step.value);
    }
    var combined = new Uint8Array(total);
    var offset = 0;
    for (var i = 0; i < chunks.length; i++) {
      combined.set(chunks[i], offset);
      offset += chunks[i].byteLength;
    }
    return new TextDecoder("utf-8", { fatal: true }).decode(combined);
  }

  async function parseFragment(rawHash) {
    var hash = rawHash.startsWith("#") ? rawHash.slice(1) : rawHash;
    if (!hash) {
      return { status: "empty" };
    }
    if (hash.length > MAX_HASH_LENGTH) {
      return { status: "invalid" };
    }

    var compressedMatch = /^(\d+)z\.(.+)$/.exec(hash);
    if (compressedMatch) {
      var prefixVersion = parseInt(compressedMatch[1], 10);
      if (prefixVersion > 1) {
        return { status: "unsupported" };
      }
      if (prefixVersion !== 1) {
        return { status: "invalid" };
      }
      var compressed;
      try {
        compressed = decodeBase64Url(compressedMatch[2]);
      } catch (_err) {
        return { status: "invalid" };
      }
      var jsonText;
      try {
        jsonText = await decompressDeflateRaw(compressed);
      } catch (err) {
        if (err && err.message === "browser_unsupported") {
          return { status: "browser_unsupported" };
        }
        return { status: "invalid" };
      }
      var parsed;
      try {
        parsed = JSON.parse(jsonText);
      } catch (_err) {
        return { status: "invalid" };
      }
      if (!parsed || typeof parsed !== "object") {
        return { status: "invalid" };
      }
      if (typeof parsed.v === "number" && parsed.v > 1) {
        return { status: "unsupported" };
      }
      if (parsed.v !== 1) {
        return { status: "invalid" };
      }
      if (parsed.k === "b") {
        var singleBook = normalizeBook(parsed);
        return singleBook ? { status: "book", book: singleBook } : { status: "invalid" };
      }
      if (parsed.k === "c") {
        var name = sanitizeText(parsed.n, 60);
        if (!name || !Array.isArray(parsed.b) || parsed.b.length === 0 || parsed.b.length > MAX_COLLECTION_BOOKS) {
          return { status: "invalid" };
        }
        var books = [];
        for (var i = 0; i < parsed.b.length; i++) {
          var normalized = normalizeBook(parsed.b[i]);
          if (normalized) {
            books.push(normalized);
          }
        }
        if (books.length === 0) {
          return { status: "invalid" };
        }
        return { status: "collection", name: name, books: books };
      }
      return { status: "invalid" };
    }

    var params = new URLSearchParams(hash);
    var versionParam = params.get("v");
    if (versionParam !== null && /^\d+$/.test(versionParam)) {
      var versionNum = parseInt(versionParam, 10);
      if (versionNum > 1) {
        return { status: "unsupported" };
      }
      if (versionNum !== 1) {
        return { status: "invalid" };
      }
    } else {
      return { status: "invalid" };
    }

    if (params.get("k") !== "b") {
      return { status: "invalid" };
    }

    var book = normalizeBook({
      t: params.get("t"),
      a: params.getAll("a"),
      i: params.get("i"),
      p: params.get("p"),
      y: params.get("y"),
      l: params.get("l"),
      f: params.get("f"),
      s: params.get("s"),
      n: params.get("n"),
      g: params.getAll("g"),
      c: params.get("c")
    });
    return book ? { status: "book", book: book } : { status: "invalid" };
  }

  function buildFooterSection() {
    var footer = el("section", "card stack-m");
    footer.appendChild(el("p", "", COPY.installedNote));

    var actions = el("div", "actions");
    actions.appendChild(el("span", "store-pill", COPY.appStorePill));
    actions.appendChild(el("span", "store-pill", COPY.googlePlayPill));
    var landingLink = el("a", "btn btn-secondary", COPY.landingLabel);
    landingLink.setAttribute("href", COPY.landingHref);
    actions.appendChild(landingLink);
    footer.appendChild(actions);

    footer.appendChild(el("p", "meta", COPY.localPrivacy));
    return footer;
  }

  function renderBook(container, book) {
    var card = el("section", "card share-book");

    var cover = el("div", "typo-cover spine-" + book.color);
    cover.setAttribute("aria-hidden", "true");
    if (book.authors.length > 0) {
      cover.appendChild(el("span", "typo-cover-author", book.authors[0]));
      cover.appendChild(el("span", "typo-cover-rule"));
    }
    cover.appendChild(el("span", "typo-cover-title", book.title));
    card.appendChild(cover);

    var details = el("div", "stack-m");
    var headingGroup = el("div", "stack-xs");
    headingGroup.appendChild(el("p", "meta", COPY.sharedBookLabel));
    headingGroup.appendChild(el("h1", "", book.title));
    if (book.authors.length > 0) {
      headingGroup.appendChild(el("p", "share-authors", book.authors.join(", ")));
    }
    details.appendChild(headingGroup);

    var entries = [];
    if (book.format && COPY.formats[book.format]) {
      entries.push([COPY.fields.format, COPY.formats[book.format]]);
    }
    if (book.pages) {
      entries.push([COPY.fields.pages, COPY.pagesValue(book.pages)]);
    }
    if (book.year) {
      entries.push([COPY.fields.year, String(book.year)]);
    }
    if (book.language) {
      entries.push([COPY.fields.language, book.language]);
    }
    if (book.series) {
      var seriesValue = book.seriesNumber ? book.series + " #" + book.seriesNumber : book.series;
      entries.push([COPY.fields.series, seriesValue]);
    }
    if (book.isbn) {
      entries.push([COPY.fields.isbn, book.isbn]);
    }

    if (entries.length > 0) {
      var dl = el("dl", "meta-dl");
      for (var i = 0; i < entries.length; i++) {
        var item = el("div", "meta-item");
        item.appendChild(el("dt", "", entries[i][0]));
        item.appendChild(el("dd", "", entries[i][1]));
        dl.appendChild(item);
      }
      details.appendChild(dl);
    }

    if (book.genres.length > 0) {
      var chips = el("ul", "chips");
      for (var g = 0; g < book.genres.length; g++) {
        chips.appendChild(el("li", "chip", book.genres[g]));
      }
      details.appendChild(chips);
    }

    card.appendChild(details);
    container.appendChild(card);
    container.appendChild(buildFooterSection());
  }

  function renderCollection(container, name, books) {
    var card = el("section", "card stack-l");
    var header = el("div", "stack-xs");
    header.appendChild(el("p", "meta", COPY.sharedCollectionLabel));
    header.appendChild(el("h1", "", name));
    header.appendChild(el("p", "status", COPY.booksCount(books.length)));
    card.appendChild(header);

    var list = el("ul", "share-list");
    for (var i = 0; i < books.length; i++) {
      var b = books[i];
      var row = el("li", "share-row");
      var bar = el("span", "spine-bar spine-" + b.color);
      bar.setAttribute("aria-hidden", "true");
      row.appendChild(bar);

      var textCol = el("div", "stack-xs");
      textCol.appendChild(el("p", "share-row-title", b.title));
      var subParts = [];
      if (b.authors.length > 0) {
        subParts.push(b.authors.join(", "));
      }
      if (b.pages) {
        subParts.push(COPY.pagesValue(b.pages));
      }
      if (b.year) {
        subParts.push(String(b.year));
      }
      if (subParts.length > 0) {
        textCol.appendChild(el("p", "share-row-sub", subParts.join(" · ")));
      }
      row.appendChild(textCol);
      list.appendChild(row);
    }
    card.appendChild(list);

    container.appendChild(card);
    container.appendChild(buildFooterSection());
  }

  function renderState(container, title, body) {
    var card = el("section", "card stack-m");
    card.appendChild(el("h1", "", title));
    card.appendChild(el("p", "", body));
    var actions = el("div", "actions");
    var link = el("a", "btn btn-primary", COPY.landingLabel);
    link.setAttribute("href", COPY.landingHref);
    actions.appendChild(link);
    card.appendChild(actions);
    card.appendChild(el("p", "meta", COPY.localPrivacy));
    container.appendChild(card);
  }

  function syncLanguageLinks(hash) {
    var links = document.querySelectorAll('a[hreflang]');
    for (var i = 0; i < links.length; i++) {
      var base = links[i].getAttribute("href").split("#")[0];
      links[i].setAttribute("href", hash ? base + hash : base);
    }
  }

  async function render() {
    var root = document.getElementById("share-root");
    var fallback = document.getElementById("share-fallback");
    if (!root) {
      return;
    }
    if (fallback) {
      fallback.classList.add("share-hidden");
    }
    root.textContent = "";

    var currentHash = window.location.hash || "";
    syncLanguageLinks(currentHash);

    var result = await parseFragment(currentHash);
    if (result.status === "book") {
      renderBook(root, result.book);
    } else if (result.status === "collection") {
      renderCollection(root, result.name, result.books);
    } else if (result.status === "unsupported") {
      renderState(root, COPY.unsupportedTitle, COPY.unsupportedBody);
    } else if (result.status === "browser_unsupported") {
      renderState(root, COPY.invalidTitle, COPY.browserUnsupportedBody);
    } else if (result.status === "empty") {
      renderState(root, COPY.emptyTitle, COPY.emptyBody);
    } else {
      renderState(root, COPY.invalidTitle, COPY.invalidBody);
    }
  }

  window.addEventListener("hashchange", render);
  render();
})();
