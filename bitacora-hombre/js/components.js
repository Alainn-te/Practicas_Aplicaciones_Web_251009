/* ===== COMPONENTES: cada función construye una pieza de la interfaz ===== */
const $ = (sel, root = document) => root.querySelector(sel);
function el(tag, cls = "", html = "") {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html) n.innerHTML = html;
  return n;
}
const ETIQUETA_TIPO = { conferencia: "Conferencia", magistral: "Magistral", taller: "Taller", demo: "Demostración", clausura: "Clausura" };
const pad = n => String(n).padStart(2, "0");
const esDestacado = ev => ev.tipo === "magistral" || ev.tipo === "clausura";

/* Componente: identidad y autor (panel lateral) */
function Header(c) {
  $("#titulo").textContent = c.titulo.replace(/^Bitácora\s*·\s*/i, "");
  $("#subtitulo").textContent = c.subtitulo;
  $("#totalEventos").textContent = c.dias.reduce((n, d) => n + d.eventos.filter(e => e.tipo !== "receso").length, 0);
  $("#autor").innerHTML = `<span class="rail__label">Bitácora de</span>
    <strong>${c.autor.nombre}</strong>
    <span>${c.autor.grupo}</span>
    <span>${c.autor.equipo}</span>`;
}

/* Componente: botón de día en la navegación lateral */
function DayNavItem(dia, i) {
  const n = dia.eventos.filter(e => e.tipo !== "receso").length;
  const b = el("button", "navday", `<span class="navday__n">${pad(i + 1)}</span>
    <span class="navday__txt"><strong>${dia.etiqueta}</strong><small>${dia.fecha} · ${dia.modalidad}</small></span>
    <span class="navday__count">${n}</span>`);
  return b;
}

/* Componente: tarjeta de evento */
function EventCard(ev, num) {
  const b = el("button", "card" + (esDestacado(ev) ? " card--key" : ""));
  b.innerHTML = `<span class="card__top"><span class="card__type">${ETIQUETA_TIPO[ev.tipo]}</span><span class="card__num">${pad(num)}</span></span>
    <h2 class="card__title">${ev.titulo}</h2>
    <p class="card__speaker">${ev.ponente}</p>
    <p class="card__sum">${ev.resumen}</p>
    <span class="card__more">Abrir expediente <i aria-hidden="true">→</i></span>`;
  return b;
}

/* Componente: evento (nodo + hora + tarjeta) */
function EventItem(ev, i, num, onOpen) {
  const it = el("div", `event reveal event--${i % 2 ? "down" : "up"}`);
  if (ev.tipo === "receso") {
    it.className = "event event--break reveal";
    it.innerHTML = `<span class="event__time">${ev.hora}</span><span class="event__node"></span><span class="break-label">${ev.titulo}</span>`;
    return it;
  }
  it.append(EventCard(ev, num), el("span", "event__time", ev.hora), el("span", "event__node"));
  it.querySelector(".card").addEventListener("click", () => onOpen(ev, num));
  return it;
}

/* Componente: panel de un día */
function DayPanel(dia, d, counter, onOpen) {
  const s = el("section", "day");
  s.id = dia.id;
  const [numDia, mes] = dia.fecha.split(" ");
  s.append(el("header", "day__head", `
    <span class="day__date"><b>${numDia}</b><small>${mes || ""}</small></span>
    <span class="day__info"><span class="day__idx">Día ${pad(d + 1)}</span><span class="day__name">${dia.etiqueta}</span><span class="day__meta">${dia.modalidad}</span></span>`));
  const row = el("div", "day__events");
  dia.eventos.forEach((ev, i) => {
    const num = ev.tipo === "receso" ? 0 : ++counter.n;
    row.append(EventItem(ev, i, num, onOpen));
  });
  s.append(row);
  return s;
}

/* Componente: galería de evidencia (con espacios vacíos si aún no hay fotos) */
function Evidence(ev) {
  const g = el("div", "gallery");
  (ev.evidencia || []).forEach(f => g.append(el("figure", "", `<img src="${f.src}" alt="${f.pie || ev.titulo}" loading="lazy"><figcaption>${f.pie || ""}</figcaption>`)));
  if (!ev.evidencia || !ev.evidencia.length)
    for (let i = 0; i < 2; i++) g.append(el("div", "slot", `<span>+</span>Agrega tu foto en img/<br>y enlázala en data.js`));
  return g;
}

/* Componente: expediente (modal de detalle) */
function Modal(ev, num) {
  const m = el("article", "m");
  m.innerHTML = `
    <header class="m__head">
      <div class="m__meta"><span class="m__badge">${ETIQUETA_TIPO[ev.tipo]}</span><span>Sesión ${pad(num)}</span><span>${ev.hora}</span><span>${ev.lugar}</span></div>
      <button class="m__close" aria-label="Cerrar">✕</button>
      <h2 class="m__title">${ev.titulo}</h2>
      <p class="m__who">${ev.ponente}</p>
    </header>
    <div class="m__body">
      <section class="m__col">
        <h3>Idea central</h3><p class="m__sum">${ev.resumen}</p>
        <h3>Puntos clave</h3><ol class="m__list">${ev.puntos.map(p => `<li>${p}</li>`).join("")}</ol>
        <div class="m__tags">${ev.tags.map(t => `<span>#${t}</span>`).join("")}</div>
      </section>
      <section class="m__col">
        <h3>Mi reflexión</h3>
        <p class="m__note ${ev.reflexion ? "" : "is-empty"}">${ev.reflexion || "Escribe aquí lo que aprendiste (campo «reflexion» en data.js)."}</p>
        <h3>Evidencia</h3>
      </section>
    </div>`;
  m.querySelectorAll(".m__col")[1].append(Evidence(ev));
  return m;
}
