/* ===== ARRANQUE: une datos + componentes + movimiento ===== */
(function () {
  const modal = $("#modal");
  Header(CONGRESO);

  const open = (ev, num) => { modal.replaceChildren(Modal(ev, num)); modal.showModal(); };
  modal.addEventListener("click", e => { if (e.target === modal || e.target.closest(".m__close")) modal.close(); });

  const track = $("#track"), nav = $("#dayNav"), counter = { n: 0 };
  CONGRESO.dias.forEach((dia, d) => {
    track.append(DayPanel(dia, d, counter, open));
    const b = DayNavItem(dia, d);
    b.addEventListener("click", () => goToDay(dia.id));
    nav.append(b);
  });

  Motion($("#stage"));
})();
