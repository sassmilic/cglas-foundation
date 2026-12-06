/* Footnotes that open beside their number. A marker is a plain link,
   <a class="fn-ref" href="#note-id">, to a note kept in a hidden
   <div popover id="note-id" class="fn-pop">. Clicking the marker opens the
   note next to it, flipped left or above when it would leave the screen; on
   a phone, CSS sets it along the bottom instead. Clicking elsewhere or Esc
   closes it (the popover's own behaviour), and focus goes back to the marker.
   A marker with data-fn-hover also opens its note while the mouse is over
   the marker or the note; clicking the marker keeps it open. */
(function () {
  if (!HTMLElement.prototype.showPopover) return;   // old browsers: the link just jumps to the note
  var GAP = 8, EDGE = 12;
  var opener = null;
  var hovering = false;   // the open note was opened by hover, not by a click
  var leaving = 0;

  function place(pop, ref) {
    if (matchMedia("(max-width: 760px)").matches) {
      pop.style.left = pop.style.top = "";           // the bottom sheet, from the CSS
      return;
    }
    var r = ref.getBoundingClientRect();
    var w = pop.offsetWidth, h = pop.offsetHeight;
    var vw = document.documentElement.clientWidth, vh = window.innerHeight;
    var left = r.right + GAP;                         // to the right of the number
    if (left + w > vw - EDGE) left = r.left - GAP - w;   // else to its left
    if (left < EDGE) left = Math.max(EDGE, Math.min(r.left, vw - EDGE - w));   // else under it
    var top = left === r.right + GAP || left === r.left - GAP - w ? r.top - 6 : r.bottom + GAP;
    if (ref.hasAttribute("data-fn-hover") && left !== r.right + GAP && r.top - GAP - h >= EDGE) {
      left = Math.max(EDGE, Math.min(r.left, vw - EDGE - w));   // hover: above, clear of the next marker
      top = r.top - GAP - h;
    }
    if (top + h > vh - EDGE) top = Math.max(EDGE, vh - EDGE - h);   // keep it on screen
    pop.style.left = Math.round(left) + "px";
    pop.style.top = Math.round(top) + "px";
  }

  document.addEventListener("click", function (e) {
    var ref = e.target.closest && e.target.closest("a.fn-ref");
    if (!ref) return;
    var pop = document.getElementById(ref.getAttribute("href").slice(1));
    if (!pop || !pop.hasAttribute("popover")) return;
    e.preventDefault();
    clearTimeout(leaving);
    if (hovering) {                                   // already showing: a click keeps it open
      hovering = false;
      if (pop.matches(":popover-open")) { pop.focus({ preventScroll: true }); return; }
    }
    if (pop.matches(":popover-open") && opener === ref) { pop.hidePopover(); return; }
    if (pop.matches(":popover-open")) pop.hidePopover();
    opener = ref;
    pop.showPopover();
    place(pop, ref);
    pop.focus({ preventScroll: true });
  });

  function closeSoon(pop) {
    clearTimeout(leaving);
    leaving = setTimeout(function () {                // time to cross the gap to the note
      if (hovering && pop.matches(":popover-open")) pop.hidePopover();
    }, 200);
  }

  [].forEach.call(document.querySelectorAll("a.fn-ref[data-fn-hover]"), function (ref) {
    var pop = document.getElementById(ref.getAttribute("href").slice(1));
    if (!pop) return;
    ref.addEventListener("pointerenter", function (e) {
      if (e.pointerType !== "mouse") return;          // touch: tap, as usual
      clearTimeout(leaving);
      if (pop.matches(":popover-open")) return;
      var open = document.querySelector(".fn-pop:popover-open");
      if (open && !hovering) return;                  // leave a clicked note alone
      if (open) open.hidePopover();
      if (opener) opener.setAttribute("aria-expanded", "false");
      opener = ref;
      hovering = true;
      pop.showPopover();
      place(pop, ref);
    });
    ref.addEventListener("pointerleave", function () { if (hovering) closeSoon(pop); });
    pop.addEventListener("pointerenter", function () { clearTimeout(leaving); });
    pop.addEventListener("pointerleave", function () { if (hovering) closeSoon(pop); });
  });

  document.addEventListener("toggle", function (e) {
    var pop = e.target;
    if (!pop.classList || !pop.classList.contains("fn-pop")) return;
    if (e.newState === "open") {
      if (opener) opener.setAttribute("aria-expanded", "true");
    } else if (opener && opener.getAttribute("href") === "#" + pop.id) {
      opener.setAttribute("aria-expanded", "false");
      if (!hovering && (pop.contains(document.activeElement) || document.activeElement === document.body))
        opener.focus({ preventScroll: true });
      opener = null;
      hovering = false;
    }
  }, true);

  // the page moving under an open note: close it rather than leave it adrift
  window.addEventListener("scroll", function () {
    var open = document.querySelector(".fn-pop:popover-open");
    if (open && !matchMedia("(max-width: 760px)").matches) open.hidePopover();
  }, { passive: true });
})();
