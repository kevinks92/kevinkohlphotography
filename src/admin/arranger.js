// Photo arranger: a custom Sveltia field for the ordered photo picks (Home
// photos, Portfolio page selection). It stores exactly what a multiple image
// field stores, a list of photo paths, so the site build is unchanged.
//
// Small square tiles. Click to select, Shift-click for a range, Cmd/Ctrl-click
// (or the tick box) to add or remove one. Drag any selected tile and the whole
// selection moves together; the bar above also moves the selection to the
// start, up, down or to the end, or removes it.
(function () {
  const CMS = window.CMS;
  if (!CMS || !CMS.React) return;
  const React = CMS.React;
  const h = React.createElement;
  const { useState, useRef } = React;

  const toArray = (v) => {
    if (!v) return [];
    if (typeof v.toJS === "function") v = v.toJS();
    if (typeof v === "string") return v ? [v] : [];
    return Array.isArray(v) ? v.filter(Boolean).map(String) : [];
  };
  const fileName = (p) => String(p).split("/").pop();
  const folderName = (p) => String(p).split("/").slice(-2, -1)[0] || "";

  // Move the items at `sel` (indices) so the block starts where `insertAt`
  // (an index in the original list, 0..length) was. Returns [list, newSel].
  function moveBlock(list, sel, insertAt) {
    const s = [...sel].sort((a, b) => a - b);
    const set = new Set(s);
    const block = s.map((i) => list[i]);
    const rest = list.filter((_, i) => !set.has(i));
    const at = Math.max(0, Math.min(rest.length, insertAt - s.filter((i) => i < insertAt).length));
    const out = [...rest.slice(0, at), ...block, ...rest.slice(at)];
    return [out, block.map((_, k) => at + k)];
  }

  function thumbUrl(getAsset, src) {
    try {
      const a = getAsset && getAsset(src);
      const u = a && (a.url || String(a));
      if (u && u !== "undefined" && u !== "[object Object]") return u;
    } catch (e) { /* fall through */ }
    return "";
  }

  function Arranger(props) {
    const { onChange, getAsset, pickFile, forID } = props;
    const list = toArray(props.value);
    const [sel, setSel] = useState([]);
    const [anchor, setAnchor] = useState(null);
    const [drop, setDrop] = useState(null); // insertion index while dragging
    const dragging = useRef(false);

    const selSet = new Set(sel.filter((i) => i < list.length));
    const count = selSet.size;
    const commit = (next, nextSel) => { onChange(next); setSel(nextSel || []); };

    function clickTile(e, i) {
      if (e.shiftKey && anchor !== null) {
        const [a, b] = anchor < i ? [anchor, i] : [i, anchor];
        const range = [];
        for (let k = a; k <= b; k++) range.push(k);
        setSel(e.metaKey || e.ctrlKey ? [...new Set([...selSet, ...range])] : range);
        return;
      }
      if (e.metaKey || e.ctrlKey) { toggle(i); return; }
      setSel(selSet.has(i) && count === 1 ? [] : [i]);
      setAnchor(i);
    }
    function toggle(i) {
      const n = new Set(selSet);
      n.has(i) ? n.delete(i) : n.add(i);
      setSel([...n]);
      setAnchor(i);
    }
    function moveTo(insertAt) {
      if (!count) return;
      const [next, nextSel] = moveBlock(list, [...selSet], insertAt);
      commit(next, nextSel);
      setAnchor(nextSel[0]);
    }
    const first = count ? Math.min(...selSet) : 0;
    const last = count ? Math.max(...selSet) : 0;

    function onDragStart(e, i) {
      dragging.current = true;
      if (!selSet.has(i)) { setSel([i]); setAnchor(i); }
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", "photo-arranger");
    }
    function onDragOver(e, i) {
      if (!dragging.current) return;
      e.preventDefault();
      e.stopPropagation();
      const r = e.currentTarget.getBoundingClientRect();
      setDrop(e.clientX < r.left + r.width / 2 ? i : i + 1);
    }
    function onDrop(e) {
      if (!dragging.current) return;
      e.preventDefault();
      e.stopPropagation();
      if (drop !== null) moveTo(drop);
      endDrag();
    }
    function endDrag() { dragging.current = false; setDrop(null); }

    async function addPhotos() {
      if (!pickFile) return;
      const picked = await pickFile({ kind: "image", multiple: true });
      const arr = (Array.isArray(picked) ? picked : picked ? [picked] : []).map((p) => p && p.value).filter(Boolean);
      if (arr.length) commit([...list, ...arr], arr.map((_, k) => list.length + k));
    }
    function removeSelected() {
      if (!count) return;
      commit(list.filter((_, i) => !selSet.has(i)), []);
    }

    const btn = (label, onClick, disabled, title) =>
      h("button", { type: "button", className: "pa-btn", onClick, disabled, title: title || label }, label);

    const bar = h("div", { className: "pa-bar" },
      h("span", { className: "pa-count" }, count ? `${count} selected` : `${list.length} photos`),
      btn("Select all", () => setSel(list.map((_, i) => i)), !list.length),
      btn("Clear", () => setSel([]), !count),
      h("span", { className: "pa-sep" }),
      btn("⇤ To start", () => moveTo(0), !count || first === 0, "Move selected to the start"),
      btn("← Earlier", () => moveTo(Math.max(0, first - 1)), !count || first === 0, "Move selected one place earlier"),
      btn("Later →", () => moveTo(Math.min(list.length, last + 2)), !count || last === list.length - 1, "Move selected one place later"),
      btn("To end ⇥", () => moveTo(list.length), !count || last === list.length - 1, "Move selected to the end"),
      h("span", { className: "pa-sep" }),
      btn("Remove", removeSelected, !count, "Remove selected from this list (the photo stays in Assets)"),
      h("span", { className: "pa-grow" }),
      btn("+ Add photos", addPhotos, !pickFile, "Pick photos to add at the end")
    );

    const tiles = list.map((src, i) => {
      const url = thumbUrl(getAsset, src);
      const cls = ["pa-tile", selSet.has(i) && "is-sel", drop === i && "drop-before",
        drop === i + 1 && i === list.length - 1 && "drop-after"].filter(Boolean).join(" ");
      return h("div", {
        key: src + "|" + i,
        className: cls,
        draggable: true,
        title: `${i + 1}. ${folderName(src)}/${fileName(src)}`,
        onClick: (e) => clickTile(e, i),
        onDragStart: (e) => onDragStart(e, i),
        onDragOver: (e) => onDragOver(e, i),
        onDrop,
        onDragEnd: endDrag,
      },
        url ? h("img", { src: url, alt: "", loading: "lazy", draggable: false }) : h("span", { className: "pa-ph" }, fileName(src)),
        h("span", { className: "pa-num" }, i + 1),
        h("input", {
          type: "checkbox", className: "pa-check", checked: selSet.has(i),
          "aria-label": `Select photo ${i + 1}, ${fileName(src)}`,
          onClick: (e) => e.stopPropagation(),
          onChange: () => toggle(i),
        })
      );
    });

    return h("div", { className: "pa", id: forID },
      bar,
      list.length
        ? h("div", { className: "pa-grid", onDragOver: (e) => dragging.current && e.preventDefault(), onDrop }, tiles)
        : h("p", { className: "pa-empty" }, "No photos yet. Use “+ Add photos”."),
      h("p", { className: "pa-help" },
        "Click a photo to select it. Shift-click selects a range; Cmd/Ctrl-click or the tick box adds one. Drag any selected photo and the whole selection moves together.")
    );
  }

  // Small grid in the preview pane too, instead of one huge photo per row.
  function ArrangerPreview(props) {
    const list = toArray(props.value);
    const getAsset = props.getAsset;
    return h("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(72px, 1fr))", gap: "4px" } },
      list.map((src, i) => {
        const url = thumbUrl(getAsset, src);
        return url
          ? h("img", { key: src + i, src: url, alt: "", style: { width: "100%", aspectRatio: "1", objectFit: "contain", background: "#f3f3f1", display: "block" } })
          : h("div", { key: src + i, style: { aspectRatio: "1", background: "#eee" } });
      }));
  }

  CMS.registerFieldType("photo_arranger", Arranger, ArrangerPreview);

  // Preview pane: keep any other photo small, so a long entry is easy to scan.
  if (CMS.registerPreviewStyle) {
    CMS.registerPreviewStyle(
      'section[data-field-type="image"] img, section[data-field-type="file"] img { max-height: 160px !important; width: auto !important; }',
      { raw: true }
    );
  }
})();
