/* ===== MOVIMIENTO: scroll horizontal, arrastre, progreso y aparición =====
   El progreso se expone como la variable CSS --p (0 → 1) en <body>,
   así cada diseño decide cómo dibujarlo (barra, línea vertical, etc.). */
function Motion(stage) {
  const hint = $("#hint");

  // Rueda del mouse → desplazamiento horizontal suave
  let target = stage.scrollLeft, raf, animating = false;
  stage.addEventListener("wheel", e => {
    if ($("dialog[open]")) return;
    e.preventDefault();
    target = Math.max(0, Math.min(stage.scrollWidth - stage.clientWidth, target + (e.deltaY + e.deltaX)));
    cancelAnimationFrame(raf);
    animating = true;
    const step = () => { stage.scrollLeft += (target - stage.scrollLeft) * 0.12; if (Math.abs(target - stage.scrollLeft) > 1) raf = requestAnimationFrame(step); else animating = false; };
    step();
  }, { passive: false });

  // Arrastrar con el mouse
  let down = false, sx = 0, sl = 0, moved = false;
  stage.addEventListener("pointerdown", e => { if (e.pointerType !== "mouse") return; down = true; moved = false; sx = e.clientX; sl = stage.scrollLeft; });
  window.addEventListener("pointermove", e => {
    if (!down) return;
    if (Math.abs(e.clientX - sx) > 5) { moved = true; stage.classList.add("is-drag"); }
    if (moved) { stage.scrollLeft = sl - (e.clientX - sx); target = stage.scrollLeft; }
  });
  window.addEventListener("pointerup", () => { down = false; stage.classList.remove("is-drag"); });
  stage.addEventListener("click", e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);

  // Flechas del teclado
  stage.addEventListener("keydown", e => {
    if (e.key === "ArrowRight") stage.scrollBy({ left: 340, behavior: "smooth" });
    if (e.key === "ArrowLeft") stage.scrollBy({ left: -340, behavior: "smooth" });
  });

  // Progreso, fondo con parallax y día activo
  const days = [...document.querySelectorAll(".day")], btns = [...document.querySelectorAll("#dayNav button")];
  stage.addEventListener("scroll", () => {
    if (!animating) target = stage.scrollLeft;
    const max = Math.max(1, stage.scrollWidth - stage.clientWidth);
    document.body.style.setProperty("--p", (stage.scrollLeft / max).toFixed(4));
    document.body.style.setProperty("--gx", -stage.scrollLeft * 0.25 + "px");
    const mid = stage.scrollLeft + stage.clientWidth * 0.35;
    let act = 0; days.forEach((d, i) => { if (d.offsetLeft <= mid) act = i; });
    btns.forEach((b, i) => { b.classList.toggle("is-active", i === act); b.setAttribute("aria-current", i === act ? "true" : "false"); });
    if (stage.scrollLeft > 80) hint.classList.add("is-hidden");
  });

  // Aparición de eventos al entrar en pantalla
  const io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add("is-in"); io.unobserve(x.target); } }), { root: stage, threshold: 0.15 });
  document.querySelectorAll(".reveal").forEach((n, i) => { n.style.transitionDelay = (i % 4) * 70 + "ms"; io.observe(n); });
  stage.dispatchEvent(new Event("scroll"));
}

/* Ir a un día desde la navegación */
function goToDay(id) {
  const s = $("#stage"), d = document.getElementById(id);
  s.scrollTo({ left: d.offsetLeft - 40, behavior: "smooth" });
}
