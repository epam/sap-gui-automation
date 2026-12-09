// dbacockpit\check.js - assertions of the step. POST judges the screen this step ended on (Diagnostics: Missing Tables and Indexes, result tree).
// Placeholders used (kind):
//   {SCREEN_TITLE_TEXT}  language default: English text recorded on the sandbox, same on every system (the skill assumes an English logon) (declared in dbacockpit\config.js, @fixed)
// ASSUMES: each of the four result groups has a child node per object type only when something was found, so any child in any group is a finding:
//          DD_OBJECTS "Objects missing in the database", DC_OBJECTS "Inconsistent objects", DF_OBJECTS "Other checks", DO_OBJECTS "Optional indexes".
// LIMIT:   the check is for the database connection the cockpit opens (DEFAULT); another connection is not looked at. The step expands every category, so the
//          tree is read with its children; if a group were not expanded its children would not be in the dump and the check would pass wrongly (the step expands all of them).
var CHECK = {
    POST: {
        label: "dbacockpit: no missing, inconsistent or optional-index objects",
        expect: [
            { contains: "{SCREEN_TITLE_TEXT}", ignoreCase: true, section: "SCREEN CONTEXT", label: "right screen: missing tables and indexes" },
            { regex: "\\[TREE\\] id=\\S*cntlDMTICTRL\\S* [^\\r\\n]*complete=yes", section: "SHELLS", label: "result tree read completely" },
            { regex: "^DD_OBJECTS\\t", section: "SHELLS", label: "group 'objects missing in the database' present" },
            { regex: "^DC_OBJECTS\\t", section: "SHELLS", label: "group 'inconsistent objects' present" },
            { regex: "^DF_OBJECTS\\t", section: "SHELLS", label: "group 'other checks' present" },
            { regex: "^DO_OBJECTS\\t", section: "SHELLS", label: "group 'optional indexes' present" },
            { regex: "^\\S+\\t(?:DD_OBJECTS|DC_OBJECTS|DF_OBJECTS|DO_OBJECTS)\\t", not: true, section: "SHELLS", label: "no entry in any of the four result groups" }
        ]
    }
};
