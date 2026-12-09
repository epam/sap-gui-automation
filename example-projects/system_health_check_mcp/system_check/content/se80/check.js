// se80\check.js - assertions of the step. POST judges the screen this step ended on (SE80 worklist of inactive objects, expanded).
// ASSUMES: SE80 Utilities > Settings > "Browser-Based Input Fields" is on for the logon user (the step never changes it). The worklist tree shows one root node (the worklist)
//          and one more node per inactive object; no other node = no inactive object. The step asks for all users (*).
// LIMIT:   with the setting off the worklist cannot be opened by the script: the first assertion fails and the check label says what to do (adjust the setting, or check manually).
//          The root node is titled with the filter ("Inactive Objects *" = all users, seen on a system with 808 nodes). Any node below it fails; the node count is in the dump header.
//          The tree is only judged when it was read completely (complete=yes).
// Placeholders used (kind): none.
var CHECK = {
    POST: {
        label: "se80: no inactive objects. If the first line fails, the SE80 setting Browser-Based Input Fields is off for this user: inactive objects cannot be read automatically; switch it on (SE80 > Utilities > Settings) or check them manually",
        expect: [
            { regex: "shellcont\\[1\\]/shell/shellcont\\[0\\]/shell/shellcont\\[1\\]/shell", section: "SHELLS", label: "setting Browser-Based Input Fields is on (worklist control present)" },
            { regex: "\\[TREE\\][^\\r\\n]*complete=yes", section: "SHELLS", label: "worklist tree read completely" },
            { regex: "^ +\\d+\\t +\\d+\\t", not: true, section: "SHELLS", label: "no inactive object below the worklist root" }
        ]
    }
};
