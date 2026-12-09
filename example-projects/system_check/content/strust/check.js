// strust\check.js - assertions of the step. POST judges the screen this step ended on (the PSE tree with every folder expanded). The action on pass/fail is set in scenario.js.
// Placeholders used (kind):
//   {PSE_EXPIRING_TEXT}      language default: English text recorded on the sandbox, same on every system (the skill assumes an English logon) (declared in strust\config.js)
//   {STATUS_OK_TEXT}         language default: same kind (declared in strust\config.js)
//   {STATUS_SYSTEM_PSE_TEXT} language default: same kind (declared in strust\config.js)
// ASSUMES: the status of a tree node is its tooltip (engine 2.10 and later write it as the last column of the [TREE] rows in the dump). A node is fine when its tooltip
//          is empty (a container), a PSE file name (*.pse, a PSE with entries below it), "Local PSE OK" (green) or "Selected entry is the system PSE". Every other
//          tooltip is reported, for example "PSE missing on database" (the red cross): restrictive on purpose, a status text not known yet is a finding too.
//          Tree rows are told apart from grid rows by their key, which starts with an upper-case letter (the regex below is case sensitive).
// LIMIT:   a PSE that was never created is shown as a red cross, so on a system that does not use all PSE types this check reports them: a person judges them.
var CHECK = {
    POST: {
        label: "strust: no red or expiring PSE entry",
        expect: [
            { contains: "SSL client", label: "right screen: PSE tree" },
            { contains: "text\ttooltip", section: "SHELLS", label: "the tree was read with the status column (engine 2.10 or later)" },
            { contains: "{PSE_EXPIRING_TEXT}", ignoreCase: true, not: true, label: "no PSE node marked expiring" },
            { regex: "^[A-Z][A-Z0-9<>_ ]*\\t[^\\t]*\\t[^\\t]*\\t(?!$|[^\\t]*\\.pse$|{STATUS_OK_TEXT}$|{STATUS_SYSTEM_PSE_TEXT}$)", not: true, section: "SHELLS", label: "no node with a status other than OK" }
        ]
    }
};
