// content\sysinfo\run.js - system information and software components. Called by the engine as run(engine, params).
//   engine.call(label, fm, inputs)    calls a function module (traced by the engine); the answer has ok, exception, problem(), count(table), rows(table), value(name), field(structure, name)
//   engine.emit(dataset, rows, meta)  hands a dataset (declared in task.js) to the engine
//   engine.result(status, text)       OK | FINDINGS | NOT CHECKED | ERROR and one sentence of what was found

function run(engine, params) {
    var info, comp, i, items = [], rows = [], texts = {}, refs, parts, name, version;

    // STEP 1 - CALL RFC_SYSTEM_INFO: the system data. Structure RFCSI_EXPORT (field names are known from the function's documentation, they cannot be listed through COM)
    //   and two scalars. A field the system does not return reads as empty.
    info = engine.call("system info", "RFC_SYSTEM_INFO", {});
    if (!info.ok) { engine.result("ERROR", info.problem()); return; }
    parts = [
        ["System id", info.field("RFCSI_EXPORT", "RFCSYSID")],
        ["Instance number", info.value("INSTANCE_NUMBER")],
        ["Host", info.field("RFCSI_EXPORT", "RFCHOST")],
        ["SAP release", info.field("RFCSI_EXPORT", "RFCSAPRL")],
        ["Kernel release", info.field("RFCSI_EXPORT", "RFCKERNRL")],
        ["Database system", info.field("RFCSI_EXPORT", "RFCDBSYS")],
        ["Database host", info.field("RFCSI_EXPORT", "RFCDBHOST")],
        ["Operating system", info.field("RFCSI_EXPORT", "RFCOPSYS")],
        ["Character code page", info.field("RFCSI_EXPORT", "RFCCHARTYP")],
        ["S/4HANA", info.value("S4_HANA") === "X" ? "yes" : "no"]
    ];
    for (i = 0; i < parts.length; i++) { items.push({ ITEM: parts[i][0], VALUE: parts[i][1] }); }
    version = info.field("RFCSI_EXPORT", "RFCSYSID") + " " + info.field("RFCSI_EXPORT", "RFCSAPRL") + " on " + info.field("RFCSI_EXPORT", "RFCDBSYS");

    // STEP 2 - CALL /SDF/SWCM_GET_SYSTEM_INFO: the software components (table CVERS) and their texts.
    //   inputs    none
    //   reads     tables TT_CVERS (component, release, support package level, type) and TT_CVERS_REF (component, language, text)
    comp = engine.call("components", "/SDF/SWCM_GET_SYSTEM_INFO", {});
    if (!comp.ok) { engine.result("ERROR", comp.problem()); return; }
    refs = comp.rows("TT_CVERS_REF");
    for (i = 0; i < refs.length; i++) { if (refs[i].LANGU === "E") { texts[refs[i].COMPONENT] = refs[i].DESC_TEXT; } }
    name = comp.rows("TT_CVERS");
    for (i = 0; i < name.length; i++) {
        rows.push({ COMPONENT: name[i].COMPONENT, RELEASE: name[i].SAPRELEASE, SP_LEVEL: name[i].EXTRELEASE, TYPE: name[i].COMP_TYPE, DESCRIPTION: texts[name[i].COMPONENT] || "" });
    }

    // STEP 3 - hand over the datasets and report. Information only: the status is OK.
    engine.emit("system", items, { expected: items.length, examined: items.length });
    engine.emit("components", rows, { source: comp, table: "TT_CVERS" });
    engine.result("OK", version + ", " + rows.length + " software component(s)");
}
