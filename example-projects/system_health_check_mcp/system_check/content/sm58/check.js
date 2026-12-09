// sm58\check.js - assertions of the step. POST judges the screen this step ended on (tRFC list, all dates, users, functions, destinations, statuses).
// Placeholders used (kind):
//   {FAILED_TEXT}      language default: English text recorded on the sandbox, same on every system (the skill assumes an English logon) (declared in sm58\config.js, @fixed)
//   {EMPTY_LIST_TEXT}  language default: English text of the standard SAP message, same on every system (declared in sm58\config.js, @fixed)
// ASSUMES: any failed tRFC entry is a finding, however old (the filter has no date limit); the list header shows the counter "Number of failed entries".
// LIMIT:   a system in use with old failed entries FAILS every time until they are reorganised or deleted: that is a finding, not a defect of the check. An empty
//          result is expected to show the standard message instead of the header; if it shows something else the check FAILS (restrictive) and a person looks.
var CHECK = {
    POST: {
        label: "sm58: no failed tRFC entries",
        expect: [
            { regex: "(?:{FAILED_TEXT}\\s+0\\s*$|{EMPTY_LIST_TEXT})", flags: "i", section: "SHELLS", label: "failed entries counter is 0 (or the list is empty)" }
        ]
    }
};
