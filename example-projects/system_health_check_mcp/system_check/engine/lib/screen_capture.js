// lib\screen_capture.js - saves what the SAP GUI session shows right now.
// Shared by runner.js (final capture) and by <step>\run.js (step captures via captureScreen).
// Loaded with eval(); it defines the global object SC. JScript/ES3, ASCII only. Do not run directly.
//
// One capture = two files with the same base name:
//   screens\<base>.png         screenshot of the active window (.bmp only if the PNG conversion failed, see SC.screenshot)
//   screen_dumps\<base>.txt    text dump (UTF-8), layout below
//
// Dump layout - sections look like "=== NAME [source] ===", tables are tab-separated:
//   CAPTURE           [lib]             base name (script, time, step, label), local time with UTC offset, UTC time, active window
//   SESSION INFO      [session.Info]    system, client, user, transaction, program, screen number ...
//   SCREEN CONTEXT    [object props]    window titles and status bar (message type, id, number, text)
//   EXTRACTION ERRORS [lib]             every read that failed: control Id, method, exact error ("(none)" if all reads worked)
//   CONTENT           [derived]         fields, labels, buttons, checkboxes, tabs - taken from OBJECT TREE, plus "Extra"
//   SHELLS            [control APIs]    data + GUI state of grids, trees, text editors, table controls
//   TOOLBARS          [derived]         toolbar buttons - taken from OBJECT TREE
//   MENUS             [derived]         menu entries as paths - taken from OBJECT TREE
//   OBJECT TREE       [raw]             every object except menus: Id, Type, SubType, Name, Text, Tooltip, Changeable
//
// Value legend (also written at the top of every dump):
//   empty cell = SAP returned an empty value | <ERR> = the read failed (see EXTRACTION ERRORS) | n/a = the control does not offer this property
// Every grid / tree / table header ends with errors=N and complete=yes|no (complete=no: rows missing, truncated or read errors).
// A grid header shows titleErrors=N when column titles could not be read; that does not make the grid incomplete (the data is exact).

SC = {};


// ---------- settings ----------

SC.MAX_ROWS = 1000;   // rows written per grid / tree; a "truncated" line says how many were left out
SC.MAX_ERRORS = 50;   // error lines listed in EXTRACTION ERRORS; further errors are only counted
SC.READ_ERROR = "<ERR>";

// Object types listed in the CONTENT section, and the extra properties shown for them.
SC.CONTENT_TYPES = {
    GuiTextField: 1, GuiCTextField: 1, GuiPasswordField: 1, GuiLabel: 1, GuiButton: 1,
    GuiCheckBox: 1, GuiRadioButton: 1, GuiComboBox: 1, GuiTab: 1
};
SC.EXTRA_PROPERTIES = {
    GuiTextField: ["Required", "MaxLength"], GuiCTextField: ["Required", "MaxLength"], GuiPasswordField: ["Required"],
    GuiCheckBox: ["Selected"], GuiRadioButton: ["Selected"], GuiComboBox: ["Key", "Required"], GuiButton: ["IconName"]
};


// ---------- small helpers ----------

SC.fso = new ActiveXObject("Scripting.FileSystemObject");

SC.two = function (n) {
    return (n < 10 ? "0" : "") + n;
}

// 20261104_093253
SC.stamp = function (d) {
    return d.getFullYear() + SC.two(d.getMonth() + 1) + SC.two(d.getDate()) + "_" + SC.two(d.getHours()) + SC.two(d.getMinutes()) + SC.two(d.getSeconds());
};

// 2026-11-04T09:32:53+01:00 (local time with UTC offset)
SC.isoLocal = function (d) {
    var offset = -d.getTimezoneOffset();
    var sign = offset < 0 ? "-" : "+";
    var abs = Math.abs(offset);
    return d.getFullYear() + "-" + SC.two(d.getMonth() + 1) + "-" + SC.two(d.getDate()) + "T" +
        SC.two(d.getHours()) + ":" + SC.two(d.getMinutes()) + ":" + SC.two(d.getSeconds()) +
        sign + SC.two(Math.floor(abs / 60)) + ":" + SC.two(abs % 60);
};

// 2026-11-04T08:32:53Z
SC.isoUtc = function (d) {
    return d.getUTCFullYear() + "-" + SC.two(d.getUTCMonth() + 1) + "-" + SC.two(d.getUTCDate()) + "T" +
        SC.two(d.getUTCHours()) + ":" + SC.two(d.getUTCMinutes()) + ":" + SC.two(d.getUTCSeconds()) + "Z";
};

// Value as one clean table cell: no tabs or line breaks, no trailing blanks.
SC.cell = function (value) {
    if (value === null || typeof value === "undefined") { return ""; }
    return String(value).replace(/[\t\r\n]+/g, " ").replace(/\s+$/, "");
};

// Property of a SAP object as a cell; "" if the object does not have it (used for the raw tree).
SC.get = function (obj, property) {
    try { return SC.cell(obj[property]); } catch (e) { return ""; }
};

// Property for GUI-state fields: "n/a" if the control does not offer it, so it differs from an empty value.
SC.state = function (obj, property) {
    try { return SC.cell(obj[property]); } catch (e) { return "n/a"; }
};

// Exact error text of a caught exception, with the COM error number when there is one.
SC.errText = function (e) {
    var text = "";
    var number = "";
    try { text = e.message ? e.message : (e.description ? e.description : String(e)); } catch (e1) { text = "unknown error"; }
    try { if (e.number) { number = " [0x" + (e.number >>> 0).toString(16) + "]"; } } catch (e2) { number = ""; }
    return SC.cell(text) + number;
};

// Records a failed read (control Id, method / property, exact error). Only SC.MAX_ERRORS lines are kept, all are counted.
SC.addError = function (st, control, method, e) {
    st.errorCount++;
    if (st.errors.length < SC.MAX_ERRORS) { st.errors.push([SC.cell(control), SC.cell(method), SC.errText(e)].join("\t")); }
};

// SAP collection (Count / Item) -> JavaScript array of strings
SC.toArray = function (collection) {
    var items = [];
    var i;
    for (i = 0; i < collection.Count; i++) { items.push(String(collection.Item(i))); }
    return items;
};

// "before press btnSTARTSEL" -> "before_press_btnSTARTSEL" (safe for file names)
SC.fileLabel = function (label) {
    return String(label).replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
};

SC.ensureFolder = function (path) {
    var parts = path.split("\\");
    var current = parts[0];
    var i;
    for (i = 1; i < parts.length; i++) {
        current += "\\" + parts[i];
        if (!SC.fso.FolderExists(current)) { SC.fso.CreateFolder(current); }
    }
};

SC.writeUtf8 = function (path, text) {
    var stream = new ActiveXObject("ADODB.Stream");
    stream.Type = 2;   // text
    stream.Charset = "utf-8";
    stream.Open();
    stream.WriteText(text);
    stream.SaveToFile(path, 2);   // 2 = overwrite
    stream.Close();
};


// ---------- readers for controls the object tree cannot show (SHELLS section) ----------
// Each reader appends its lines to st.shells. The first line (header) is written last, when the counts are known.

// SAP sends the rows of a large ALV grid to the front end in blocks: rows that were never scrolled into view read as blank
// (or as a placeholder such as 0000000069). Scroll through the grid once so every row is loaded, then put the view back.
SC.loadGridRows = function (grid, count, st, id) {
    var first = 0;
    var step = 1;
    var top;
    try {
        first = Number(grid.FirstVisibleRow);
        step = Number(grid.VisibleRowCount);
        if (isNaN(first)) { first = 0; }
        if (isNaN(step) || step < 1) { step = 1; }
        if (count <= step) { return; }
        for (top = step; top < count; top += step) { grid.FirstVisibleRow = top; }
        grid.FirstVisibleRow = first;
    } catch (e) {
        SC.addError(st, id, "FirstVisibleRow (scroll to load rows)", e);
        try { grid.FirstVisibleRow = first; } catch (e1) { }
    }
};

// ALV grid: all rows and columns, also the rows scrolled out of view.
SC.readGrid = function (grid, st) {
    var id = SC.get(grid, "Id");
    var errorsBefore = st.errorCount;
    var rowCount = -1;
    var columns = [];
    var titles = [];
    var types = [];
    var haveTypes = false;
    var titleErrors = 0;
    var i, row, line, value, shown, headerIndex, complete;

    headerIndex = st.shells.length;
    st.shells.push("");

    try { rowCount = Number(grid.RowCount); } catch (e) { SC.addError(st, id, "RowCount", e); }
    if (isNaN(rowCount)) { rowCount = -1; }
    try { columns = SC.toArray(grid.ColumnOrder); } catch (e1) { columns = []; SC.addError(st, id, "ColumnOrder", e1); }
    for (i = 0; i < columns.length; i++) {
        try { titles.push(SC.cell(grid.GetColumnTitles(columns[i]).Item(0))); } catch (e2) { titles.push(SC.READ_ERROR); titleErrors++; SC.addError(st, id, "GetColumnTitles(" + columns[i] + ")", e2); }
        try { value = SC.cell(grid.GetColumnDataType(columns[i])); } catch (e3) { value = "n/a"; }
        if (value !== "n/a") { haveTypes = true; }
        types.push(value);
    }

    st.shells.push("row\t" + columns.join("\t"));
    st.shells.push("title\t" + titles.join("\t"));
    if (haveTypes) { st.shells.push("dataType\t" + types.join("\t")); }

    shown = rowCount > 0 ? Math.min(rowCount, SC.MAX_ROWS) : 0;
    if (shown > 0) { SC.loadGridRows(grid, shown, st, id); }
    for (row = 0; row < shown; row++) {
        line = [row];
        for (i = 0; i < columns.length; i++) {
            try { line.push(SC.cell(grid.GetCellValue(row, columns[i]))); } catch (e4) { line.push(SC.READ_ERROR); SC.addError(st, id, "GetCellValue(" + row + "," + columns[i] + ")", e4); }
        }
        st.shells.push(line.join("\t"));
    }
    if (rowCount > shown) { st.shells.push("... truncated: " + (rowCount - shown) + " more rows (SC.MAX_ROWS=" + SC.MAX_ROWS + ")"); }

    complete = rowCount >= 0 && shown === rowCount && (st.errorCount - errorsBefore - titleErrors) === 0;
    var title = SC.get(grid, "Title");
    st.shells[headerIndex] = "[GRID] id=" + id + " rows=" + (rowCount >= 0 ? rowCount : SC.READ_ERROR) + " capturedRows=" + shown +
        " visibleRows=" + SC.state(grid, "VisibleRowCount") + " columns=" + columns.length +
        " firstVisibleRow=" + SC.state(grid, "FirstVisibleRow") + " firstVisibleColumn=" + SC.state(grid, "FirstVisibleColumn") +
        " currentCell=" + SC.state(grid, "CurrentCellRow") + "," + SC.state(grid, "CurrentCellColumn") +
        " selectedRows=" + SC.state(grid, "SelectedRows") + " selectedColumns=" + SC.state(grid, "SelectedColumns") +
        (title !== "" ? " title=" + title : "") +
        " errors=" + (st.errorCount - errorsBefore) + (titleErrors > 0 ? " titleErrors=" + titleErrors : "") + " complete=" + (complete ? "yes" : "no");
    st.shells.push("");
};

// Tree: all LOADED nodes with key, parent and text (plus the column values of list / column trees) and, last, the tooltip of the node.
// A collapsed folder's children are not loaded: a step that wants them in the dump expands the folders first.
SC.readTree = function (tree, st) {
    var id = SC.get(tree, "Id");
    var errorsBefore = st.errorCount;
    var keys = [];
    var keysRead = false;
    var columns = [];
    var treeType = "";
    var i, c, key, line, shown, headerIndex, complete;

    headerIndex = st.shells.length;
    st.shells.push("");

    try { treeType = String(tree.GetTreeType()); } catch (e) { treeType = SC.READ_ERROR; SC.addError(st, id, "GetTreeType", e); }
    try { keys = SC.toArray(tree.GetAllNodeKeys()); keysRead = true; } catch (e1) { keys = []; SC.addError(st, id, "GetAllNodeKeys", e1); }
    if (treeType !== "" && treeType !== "0" && treeType !== SC.READ_ERROR) {
        try { columns = SC.toArray(tree.GetColumnNames()); } catch (e2) { columns = []; SC.addError(st, id, "GetColumnNames", e2); }
    }

    st.shells.push("key\tparent\ttext" + (columns.length > 0 ? "\t" + columns.join("\t") : "") + "\ttooltip");

    shown = Math.min(keys.length, SC.MAX_ROWS);
    for (i = 0; i < shown; i++) {
        key = keys[i];
        line = [SC.cell(key)];
        try { line.push(SC.cell(tree.GetParent(key))); } catch (e3) { line.push(SC.READ_ERROR); SC.addError(st, id, "GetParent(" + key + ")", e3); }
        try { line.push(SC.cell(tree.GetNodeTextByKey(key))); } catch (e4) { line.push(SC.READ_ERROR); SC.addError(st, id, "GetNodeTextByKey(" + key + ")", e4); }
        for (c = 0; c < columns.length; c++) {
            try { line.push(SC.cell(tree.GetItemText(key, columns[c]))); } catch (e5) { line.push(SC.READ_ERROR); SC.addError(st, id, "GetItemText(" + key + "," + columns[c] + ")", e5); }
        }
        // Last column: the tooltip of the node. Trees often show a status only as an icon whose meaning is this tooltip (for example "Local PSE OK").
        // A tree that does not offer it gives n/a (not an extraction error: the dump stays complete).
        try { line.push(SC.cell(tree.GetNodeToolTip(key))); } catch (e6) { line.push("n/a"); }
        st.shells.push(line.join("\t"));
    }
    if (keys.length > shown) { st.shells.push("... truncated: " + (keys.length - shown) + " more nodes (SC.MAX_ROWS=" + SC.MAX_ROWS + ")"); }

    complete = keysRead && shown === keys.length && st.errorCount === errorsBefore;
    st.shells[headerIndex] = "[TREE] id=" + id + " nodes=" + (keysRead ? keys.length : SC.READ_ERROR) + " capturedNodes=" + shown +
        " treeType=" + treeType + " selectedNode=" + SC.state(tree, "SelectedNode") +
        " topNode=" + SC.state(tree, "TopNode") +
        " errors=" + (st.errorCount - errorsBefore) + " complete=" + (complete ? "yes" : "no");
    st.shells.push("");
};

// Scrolling: every scrollbar is found again by its id for every read and every set. A scrollbar object that was read through a
// reference that is kept refuses a later Position set ("Object doesn't support this action"); a freshly found one does not.
SC.relId = function (id) { return String(id).replace(/^\/app\/con\[\d+\]\/ses\[\d+\]\//, ""); };
SC.find = function (st, id) { return st.session.findById(SC.relId(id)); };
// Sets the vertical scrollbar of the object and returns the position SAP really took (it clamps at the end).
SC.setScroll = function (st, id, position) {
    SC.find(st, id).VerticalScrollbar.Position = position;
    return Number(SC.find(st, id).VerticalScrollbar.Position);
};

// Classic table control: the front end keeps only the visible rows, so the control is scrolled page by page (one page =
// the number of visible rows) until every row was read, then put back to the position it had.
SC.readTable = function (table, st) {
    var id = SC.get(table, "Id");
    var errorsBefore = st.errorCount;
    var columnCount = 0;
    var visibleRows = 0;
    var rowsTotal = -1;
    var titles = [];
    var scroll = "n/a";
    var originPos = 0;
    var maximum = 0;
    var shownTarget = 0;
    var scrolled = false;
    var visibleOnly = false;
    var lines = {};
    var blanks = {};
    var captured = 0;
    var emptyRows = 0;
    var lastAbs = -1;
    var guard, target, pos, c, headerIndex, complete, i;

    headerIndex = st.shells.length;
    st.shells.push("");

    try { columnCount = table.Columns.Count; } catch (e) { columnCount = 0; SC.addError(st, id, "Columns.Count", e); }
    try { visibleRows = Number(table.VisibleRowCount); } catch (e1) { visibleRows = 0; SC.addError(st, id, "VisibleRowCount", e1); }
    if (isNaN(visibleRows)) { visibleRows = 0; }
    try { rowsTotal = Number(table.RowCount); } catch (e2) { rowsTotal = -1; SC.addError(st, id, "RowCount", e2); }
    if (isNaN(rowsTotal)) { rowsTotal = -1; }
    try { scroll = SC.cell(SC.find(st, id).VerticalScrollbar.Position); } catch (e3) { scroll = "n/a"; }
    for (c = 0; c < columnCount; c++) {
        try { titles.push(SC.cell(table.Columns.Item(c).Title)); } catch (e4) { titles.push(SC.READ_ERROR); SC.addError(st, id, "Columns.Item(" + c + ").Title", e4); }
    }

    // One page: the rows that are on the screen now, numbered from the position the table is scrolled to. A row of which no cell
    // can be read at all is a blank filler line of the control, not data: it is counted as emptyRows, not as an error.
    function readPage(start, limit) {
        var r, k, ln, tbl, failed;
        try { tbl = SC.find(st, id); } catch (eF) { SC.addError(st, id, "findById", eF); return; }
        for (r = 0; r < visibleRows; r++) {
            if (start + r >= limit) { break; }
            if (lines.hasOwnProperty(start + r) || blanks.hasOwnProperty(start + r)) { continue; }
            ln = [start + r];
            failed = [];
            for (k = 0; k < columnCount; k++) {
                try { ln.push(SC.cell(tbl.GetCell(r, k).Text)); } catch (e5) { ln.push(SC.READ_ERROR); failed.push([k, e5]); }
            }
            if (columnCount > 0 && failed.length === columnCount) {
                blanks[start + r] = 1;
                emptyRows++;
            } else {
                for (k = 0; k < failed.length; k++) { SC.addError(st, id, "GetCell(" + (start + r) + "," + failed[k][0] + ").Text", failed[k][1]); }
                lines[start + r] = ln.join("\t");
                captured++;
                if (start + r > lastAbs) { lastAbs = start + r; }
            }
        }
    }

    if (visibleRows > 0 && rowsTotal > visibleRows) {
        shownTarget = Math.min(rowsTotal, SC.MAX_ROWS);
        try {
            originPos = Number(SC.find(st, id).VerticalScrollbar.Position);
            if (isNaN(originPos)) { originPos = 0; }
            maximum = Number(SC.find(st, id).VerticalScrollbar.Maximum);
            if (isNaN(maximum)) { maximum = 0; }
            guard = Math.ceil(shownTarget / visibleRows) + 2;
            for (target = 0; guard > 0 && captured + emptyRows < shownTarget; target += visibleRows) {
                guard--;
                pos = SC.setScroll(st, id, maximum > 0 ? Math.min(target, maximum) : target);
                readPage(pos, shownTarget);
                scrolled = true;
                if (maximum > 0 && target >= maximum) { break; }
            }
        } catch (e6) {
            SC.addError(st, id, "VerticalScrollbar.Position (scroll to read all rows)", e6);
            visibleOnly = true;
        }
        if (scrolled) {
            try { SC.setScroll(st, id, originPos); } catch (e7) { SC.addError(st, id, "VerticalScrollbar.Position (restore)", e7); }
        } else {
            readPage(originPos, originPos + visibleRows);
        }
    } else {
        shownTarget = rowsTotal >= 0 ? Math.min(rowsTotal, visibleRows) : visibleRows;
        readPage(0, shownTarget);
    }

    st.shells.push("row\t" + titles.join("\t"));
    for (i = 0; i <= lastAbs; i++) {
        if (lines.hasOwnProperty(i)) { st.shells.push(lines[i]); }
    }
    if (rowsTotal > shownTarget && scrolled) { st.shells.push("... truncated: " + (rowsTotal - shownTarget) + " more rows (SC.MAX_ROWS=" + SC.MAX_ROWS + ")"); }

    complete = rowsTotal >= 0 && captured + emptyRows >= rowsTotal && st.errorCount === errorsBefore;
    st.shells[headerIndex] = "[TABLE] id=" + id + " rows=" + (rowsTotal >= 0 ? rowsTotal : SC.READ_ERROR) + " capturedRows=" + captured +
        (emptyRows > 0 ? " emptyRows=" + emptyRows : "") + " visibleRows=" + visibleRows + " columns=" + columnCount +
        " currentRow=" + SC.state(table, "CurrentRow") + " currentCol=" + SC.state(table, "CurrentCol") + " scrollPosition=" + scroll +
        " errors=" + (st.errorCount - errorsBefore) + " complete=" + (complete ? "yes" : "no") + (visibleOnly ? " (only the visible rows are readable)" : "");
    st.shells.push("");
};

// Text of one list line: the labels of the line placed at their columns.
SC.listLine = function (labels) {
    var text = "";
    var i, pad;
    labels.sort(function (a, b) { return a[0] - b[0]; });
    for (i = 0; i < labels.length; i++) {
        for (pad = labels[i][0] - text.length; pad > 0; pad--) { text += " "; }
        text += labels[i][1];
    }
    return text.replace(/\s+$/, "");
};

// The labels (lbl[col,row]) that the area shows at its current scroll position: { rows: { row: [[col, text] ...] }, maxRow }.
SC.listPage = function (st, id) {
    var children = SC.find(st, id).Children;
    var count = children.Count;
    var rows = {};
    var maxRow = -1;
    var i, child, m, r;
    for (i = 0; i < count; i++) {
        child = children(i);
        m = /\/lbl\[(\d+),(\d+)\]$/.exec(String(child.Id));
        if (m) {
            r = Number(m[2]);
            if (!rows.hasOwnProperty(r)) { rows[r] = []; }
            rows[r].push([Number(m[1]), SC.cell(child.Text)]);
            if (r > maxRow) { maxRow = r; }
        }
    }
    return { rows: rows, maxRow: maxRow, pos: 0 };
};

// Classic list (or any user area whose labels scroll vertically): every page is read by moving the area's scrollbar. The first
// rows that stay the same on every page (list header) are written once; the scrolling lines are numbered by their absolute
// position, so overlapping pages (the last page) are not repeated. The area is put back to its position afterwards.
SC.readList = function (area, st) {
    var id = SC.get(area, "Id");
    var errorsBefore = st.errorCount;
    var maximum = 0;
    var pageSize = 0;
    var origin = 0;
    var pages = [];
    var failed = false;
    var target = 0;
    var pagesMax, page, pos, scrollTop, r, p, t0, t1, top, text, abs, maxAbs, headerIndex, written, total, keys, i, k, scrollLines, frozen, complete;

    try {
        maximum = Number(SC.find(st, id).VerticalScrollbar.Maximum);
        pageSize = Number(SC.find(st, id).VerticalScrollbar.PageSize);
        origin = Number(SC.find(st, id).VerticalScrollbar.Position);
    } catch (e) { return; }
    if (isNaN(maximum) || isNaN(pageSize) || maximum <= 0 || pageSize <= 0) { return; }
    if (isNaN(origin)) { origin = 0; }

    pagesMax = Math.min(Math.ceil(maximum / pageSize) + 2, Math.ceil(SC.MAX_ROWS / pageSize) + 2);
    for (;;) {
        try {
            pos = SC.setScroll(st, id, Math.min(target, maximum));
            page = SC.listPage(st, id);
            page.pos = pos;
        } catch (e1) {
            SC.addError(st, id, "VerticalScrollbar.Position / Children (list page at " + target + ")", e1);
            failed = true;
            break;
        }
        if (pages.length === 0 && page.maxRow < 0) { break; }
        pages.push(page);
        if (target >= maximum || pages.length >= pagesMax) { break; }
        target += pageSize;
    }
    try { SC.setScroll(st, id, origin); } catch (e2) { SC.addError(st, id, "VerticalScrollbar.Position (restore)", e2); }
    if (pages.length === 0) { return; }

    // rows that are equal on the first two pages belong to the list header
    scrollTop = 0;
    if (pages.length > 1) {
        top = Math.max(pages[0].maxRow, pages[1].maxRow);
        for (r = 0; r <= top; r++) {
            t0 = pages[0].rows.hasOwnProperty(r) ? SC.listLine(pages[0].rows[r]) : "";
            t1 = pages[1].rows.hasOwnProperty(r) ? SC.listLine(pages[1].rows[r]) : "";
            if (t0 !== t1) { scrollTop = r; break; }
        }
    }

    frozen = [];
    for (r = 0; r < scrollTop; r++) {
        if (pages[0].rows.hasOwnProperty(r)) {
            text = SC.listLine(pages[0].rows[r]);
            if (text !== "") { frozen.push(text); }
        }
    }
    scrollLines = {};
    maxAbs = -1;
    for (p = 0; p < pages.length; p++) {
        for (r = scrollTop; r <= pages[p].maxRow; r++) {
            if (pages[p].rows.hasOwnProperty(r)) {
                abs = pages[p].pos + (r - scrollTop);
                if (!scrollLines.hasOwnProperty(abs)) { scrollLines[abs] = SC.listLine(pages[p].rows[r]); }
                if (abs > maxAbs) { maxAbs = abs; }
            }
        }
    }

    headerIndex = st.shells.length;
    st.shells.push("");
    st.shells.push("row\ttext");
    written = 0;
    for (i = 0; i < frozen.length; i++) { st.shells.push(written + "\t" + frozen[i]); written++; }
    total = Math.min(maxAbs + 1, SC.MAX_ROWS);
    for (k = 0; k < total; k++) {
        if (scrollLines.hasOwnProperty(k) && scrollLines[k] !== "") { st.shells.push(written + "\t" + scrollLines[k]); written++; }
    }
    if (maxAbs + 1 > total) { st.shells.push("... truncated: " + (maxAbs + 1 - total) + " more lines (SC.MAX_ROWS=" + SC.MAX_ROWS + ")"); }

    complete = !failed && maxAbs + 1 <= SC.MAX_ROWS && st.errorCount === errorsBefore;
    st.shells[headerIndex] = "[LIST] id=" + id + " lines=" + (scrollTop + maxAbs + 1) + " capturedLines=" + written +
        " pages=" + pages.length + " headerRows=" + scrollTop + " pageSize=" + pageSize + " scrollMax=" + maximum +
        " errors=" + (st.errorCount - errorsBefore) + " complete=" + (complete ? "yes" : "no");
    st.shells.push("");
};
SC.readTextEdit = function (editor, st) {
    var id = SC.get(editor, "Id");
    var errorsBefore = st.errorCount;
    var text = "";
    var ok = true;

    try { text = String(editor.Text); } catch (e) { text = SC.READ_ERROR; ok = false; SC.addError(st, id, "Text", e); }
    st.shells.push("[TEXT] id=" + id + " chars=" + (ok ? text.length : SC.READ_ERROR) + " errors=" + (st.errorCount - errorsBefore) + " complete=" + (ok ? "yes" : "no"));
    st.shells.push(text);
    st.shells.push("");
};

// Picks the reader for a GuiShell by its SubType. Unknown shells are listed so a gap is visible.
SC.readShell = function (shellObj, subType, st) {
    var id = SC.get(shellObj, "Id");
    if (subType === "GridView") { SC.readGrid(shellObj, st); }
    else if (subType === "Tree") { SC.readTree(shellObj, st); }
    else if (subType === "TextEdit") { SC.readTextEdit(shellObj, st); }
    else if (subType === "HTMLViewer") {
        st.shells.push("[HTML] id=" + id + " content is not exposed by the scripting API (see the screenshot)");
        st.shells.push("");
    } else {
        st.shells.push("[SHELL] id=" + id + " subtype=" + subType + " no reader for this control, content not extracted");
        st.shells.push("");
    }
};


// ---------- walking the object tree ----------

// One line of the OBJECT TREE section.
SC.treeRow = function (obj) {
    var subType = SC.get(obj, "SubType");
    if (subType === "") { subType = "undefined"; }
    return [SC.get(obj, "Id"), SC.get(obj, "Type"), subType, SC.get(obj, "Name"), SC.get(obj, "Text"), SC.get(obj, "Tooltip"), SC.get(obj, "Changeable")].join("\t");
};

// One line of the CONTENT section: the object plus the state that is not in the tree row.
SC.contentRow = function (obj, type) {
    var names = SC.EXTRA_PROPERTIES[type] || [];
    var extra = [];
    var text = SC.get(obj, "Text");
    var i, value;
    for (i = 0; i < names.length; i++) {
        value = SC.get(obj, names[i]);
        if (value !== "") { extra.push(names[i] + "=" + value); }
    }
    if (type === "GuiPasswordField") { text = "(masked)"; }
    return [SC.get(obj, "Id"), type, SC.get(obj, "Name"), text, SC.get(obj, "Changeable"), extra.join("; ")].join("\t");
};

// Sorts one object into the derived sections (screen context / toolbar / shell data / content).
SC.addDerived = function (obj, type, st, insideTable) {
    var id = SC.get(obj, "Id");
    if (type === "GuiUserArea") { SC.readList(obj, st); }
    if (type === "GuiMainWindow" || type === "GuiModalWindow") {
        st.context.push(["WINDOW", id, SC.get(obj, "Text"), "type=" + type].join("\t"));
    } else if (type === "GuiStatusbar") {
        st.context.push(["STATUSBAR", id, SC.get(obj, "Text"),
            "MessageType=" + SC.state(obj, "MessageType") + "; MessageId=" + SC.state(obj, "MessageId") + "; MessageNumber=" + SC.state(obj, "MessageNumber")].join("\t"));
    } else if (type === "GuiButton" && /\/tbar\[/.test(id)) {
        st.toolbars.push([id, SC.get(obj, "Text"), SC.get(obj, "Tooltip"), SC.get(obj, "Changeable")].join("\t"));
    } else if (type === "GuiTableControl") {
        SC.readTable(obj, st);
    } else if (type === "GuiShell") {
        SC.readShell(obj, SC.get(obj, "SubType"), st);
    } else if (!insideTable && SC.CONTENT_TYPES[type] === 1 && !/\/(mbar|tbar|titl|sbar)/.test(id)) {
        st.content.push(SC.contentRow(obj, type));
    }
};

// Visits an object and all its children. menuPath = path of the parent menu, insideTable = cells of a table
// control are already in the TABLE data, so they are not repeated in CONTENT.
SC.walk = function (obj, st, menuPath, insideTable) {
    var type = SC.get(obj, "Type");
    var childMenuPath = menuPath;
    var childCount = 0;
    var i, child;

    if (type === "GuiMenu") {
        childMenuPath = (menuPath === "" ? "" : menuPath + " > ") + SC.get(obj, "Text");
        st.menus.push([SC.get(obj, "Id"), childMenuPath, SC.get(obj, "Changeable")].join("\t"));
    } else {
        st.tree.push(SC.treeRow(obj));
        SC.addDerived(obj, type, st, insideTable);
        if (type === "GuiTableControl") { insideTable = true; }
    }

    try { childCount = obj.Children.Count; } catch (e) { childCount = 0; }
    for (i = 0; i < childCount; i++) {
        child = null;
        try { child = obj.Children(i); } catch (e1) { child = null; SC.addError(st, SC.get(obj, "Id"), "Children(" + i + ")", e1); }
        if (child !== null) { SC.walk(child, st, childMenuPath, insideTable); }
    }
};


// ---------- dump text ----------

SC.sessionInfo = function (session, st) {
    var rows = ["Property\tValue"];
    var properties = ["SystemName", "SystemNumber", "Client", "User", "Language", "ApplicationServer", "Transaction", "Program", "ScreenNumber", "SessionNumber"];
    var info = null;
    var i;
    try { info = session.Info; } catch (e) { info = null; SC.addError(st, "session", "Info", e); }
    if (info) {
        for (i = 0; i < properties.length; i++) { rows.push(properties[i] + "\t" + SC.state(info, properties[i])); }
    }
    return rows;
};

// CAPTURE section: which capture this is and when it was taken. baseName = file name of the dump without extension.
SC.captureInfo = function (session, baseName) {
    var now = new Date();
    var active = "n/a";
    try { active = SC.cell(session.ActiveWindow.Id); } catch (e) { active = "n/a"; }
    return ["Property\tValue",
        "Name\t" + baseName,
        "Time\t" + SC.isoLocal(now),
        "TimeUtc\t" + SC.isoUtc(now),
        "ActiveWindow\t" + active];
};

// preErrors = optional array of [control, method, message] already known (e.g. a failed screenshot).
SC.dumpText = function (session, baseName, preErrors) {
    var st = { session: session, content: [], shells: [], toolbars: [], menus: [], tree: [], context: [], errors: [], errorCount: 0 };
    var out = [];
    var windowCount = 0;
    var i;

    if (preErrors) {
        for (i = 0; i < preErrors.length; i++) {
            st.errorCount++;
            st.errors.push(SC.cell(preErrors[i][0]) + "\t" + SC.cell(preErrors[i][1]) + "\t" + SC.cell(preErrors[i][2]));
        }
    }

    try { windowCount = session.Children.Count; } catch (e) { windowCount = 0; SC.addError(st, "session", "Children.Count", e); }
    for (i = 0; i < windowCount; i++) { SC.walk(session.Children(i), st, "", false); }

    out.push("# Section sources: [lib] written by this library | [session.Info] session properties | [object props] properties of window / status bar objects | [control APIs] data read through grid/tree/text-editor/table APIs | [derived] view of OBJECT TREE rows | [raw] objects as read from the session");
    out.push("# Values: empty = SAP returned an empty value | " + SC.READ_ERROR + " = read failed, see EXTRACTION ERRORS | n/a = control does not offer this property");
    out.push("=== CAPTURE [lib] ===");
    out = out.concat(SC.captureInfo(session, baseName));
    out.push("=== SESSION INFO [session.Info] ===");
    out = out.concat(SC.sessionInfo(session, st));
    out.push("=== SCREEN CONTEXT [object props] ===");
    out.push("Kind\tId\tText\tDetails");
    out = out.concat(st.context);
    out.push("=== EXTRACTION ERRORS [lib] ===");
    out.push("Control\tMethod\tError");
    if (st.errorCount === 0) {
        out.push("(none)");
    } else {
        out = out.concat(st.errors);
        if (st.errorCount > st.errors.length) { out.push("... " + (st.errorCount - st.errors.length) + " more errors not listed (SC.MAX_ERRORS=" + SC.MAX_ERRORS + "), " + st.errorCount + " in total"); }
    }
    out.push("=== CONTENT [derived from OBJECT TREE + Extra properties] ===");
    out.push("Id\tType\tName\tText\tChangeable\tExtra");
    out = out.concat(st.content);
    out.push("=== SHELLS [control APIs] ===");
    out = out.concat(st.shells);
    out.push("=== TOOLBARS [derived from OBJECT TREE] ===");
    out.push("Id\tText\tTooltip\tChangeable");
    out = out.concat(st.toolbars);
    out.push("=== MENUS [derived from OBJECT TREE] ===");
    out.push("Id\tPath\tChangeable");
    out = out.concat(st.menus);
    out.push("=== OBJECT TREE [raw] ===");
    out.push("Id\tType\tSubType\tName\tText\tTooltip\tChangeable");
    out = out.concat(st.tree);
    return out.join("\r\n") + "\r\n";
};


// ---------- saving ----------

// BMP -> PNG with WIA (part of Windows). Throws when WIA is missing or blocked; a partial PNG is removed.
SC.bmpToPng = function (bmpPath, pngPath) {
    try {
        if (SC.fso.FileExists(pngPath)) { SC.fso.DeleteFile(pngPath, true); }
        var img = new ActiveXObject("WIA.ImageFile");
        img.LoadFile(bmpPath);
        var proc = new ActiveXObject("WIA.ImageProcess");
        proc.Filters.Add(proc.FilterInfos("Convert").FilterID);
        proc.Filters(1).Properties("FormatID").Value = "{B96B3CAF-0728-11D3-9D7B-0000F81EF32E}";
        proc.Apply(img).SaveFile(pngPath);
        if (!SC.fso.FileExists(pngPath) || SC.fso.GetFile(pngPath).Size === 0) { throw new Error("PNG file was not created"); }
    } catch (e) {
        try { if (SC.fso.FileExists(pngPath)) { SC.fso.DeleteFile(pngPath, true); } } catch (e2) { }
        throw e;
    }
};

// Screenshot of the active window (a popup, if one is open). pngPath ends in .png.
// SAP GUI always writes a BMP, which is then converted to PNG; the BMP is deleted only after the PNG is verified.
// If the conversion fails the BMP is kept (same name, .bmp) and the capture still counts as saved.
// Returns { file: the file that was saved, warn: "" or why the PNG could not be made }.
// Tool mode without screenshots: the runner puts the file no_screenshots.flag into the capture folder (the folder above screens\); then nothing is saved
// and { file: "", warn: "" } is returned. This works for run.js too (its own process), so no script has to change.
SC.screenshot = function (session, pngPath) {
    var bmpPath = pngPath.replace(/\.png$/i, ".bmp");
    if (SC.fso.FileExists(SC.fso.GetParentFolderName(SC.fso.GetParentFolderName(pngPath)) + "\\no_screenshots.flag")) { return { file: "", warn: "" }; }
    session.ActiveWindow.HardCopy(bmpPath, "image/bmp");
    if (!SC.fso.FileExists(bmpPath)) { throw new Error("screenshot file was not created"); }
    try {
        SC.bmpToPng(bmpPath, pngPath);
    } catch (e) {
        return { file: bmpPath, warn: "PNG conversion failed (" + SC.errText(e) + "), the BMP was kept: " + bmpPath };
    }
    try { SC.fso.DeleteFile(bmpPath, true); } catch (e3) { }
    return { file: pngPath, warn: "" };
};

// Writes the dump file; returns the number of lines. preErrors: see SC.dumpText.
SC.writeDump = function (session, path, preErrors) {
    var baseName = SC.fso.GetBaseName(path);
    var text = SC.dumpText(session, baseName, preErrors);
    SC.writeUtf8(path, text);
    return text.split("\r\n").length - 1;
};

// Step capture, called from <step>\run.js. Writes
//   <dir>\screens\<name>_<yyyymmdd_hhmmss>_NN_<label>.png  and  <dir>\screen_dumps\<same name>.txt
// captureDir = folder given to run.js as /capture:<dir> (the runner does this); without it the capture is refused - nothing is ever written to a guessed place.
// The dump is written even when the screenshot fails (the failure is listed in its EXTRACTION ERRORS); the error is re-thrown afterwards.
SC.captureStep = function (session, scriptFullName, stepNumber, label, captureDir) {
    var scriptDir = SC.fso.GetParentFolderName(scriptFullName);
    var scriptName = SC.fso.GetFileName(scriptDir);
    var dir = captureDir ? String(captureDir) : "";
    if (dir === "") { throw new Error("no /capture:<dir> given, capture skipped (the runner passes it; add it when starting run.js by hand)"); }

    SC.ensureFolder(dir + "\\screens");
    SC.ensureFolder(dir + "\\screen_dumps");

    var baseName = scriptName + "_" + SC.stamp(new Date()) + "_" + SC.two(stepNumber) + "_" + SC.fileLabel(label);
    var preErrors = [];
    var shotError = null;
    try {
        var shot = SC.screenshot(session, dir + "\\screens\\" + baseName + ".png");
        if (shot.warn !== "") { preErrors.push(["session.ActiveWindow", "WIA PNG conversion", shot.warn]); }
    } catch (e) {
        shotError = e;
        preErrors.push(["session.ActiveWindow", "HardCopy", SC.errText(e)]);
    }
    SC.writeDump(session, dir + "\\screen_dumps\\" + baseName + ".txt", preErrors);
    if (shotError !== null) { throw new Error("screenshot failed (dump saved): " + SC.errText(shotError)); }
};
