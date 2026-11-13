// system_parameters\DEV\global.js - EXAMPLE system parameters of ONE system (values are made up; the folder is named after the system id).
// This folder is OPTIONAL: a project whose values are all the same on every system (or that passes them with KEY=VALUE) has no system_parameters
// folder at all. Only values of kind "system-specific: no default, set in system_parameters\<SID>\global.js" belong here; everything with a default
// is in the step's config.js (for example EMPTY_LIST_TEXT in smq1\config.js), and {SYSTEM_ID} {CLIENT} {USER} {LANGUAGE} {SERVER} are built in.
// Every entry is documented in the same four lines (What / Find / Used by / Per system); see templates\global.template.js. Never put passwords or other secrets here.
var PARAMS = {
    // What: system-specific: no default, set in system_parameters\<SID>\global.js. Date format of the SAP users who run the scripts (tokens dd mm yyyy).
    // Find: read any date on a screen of the logged-on user, or System > User Profile > Own Data > Defaults > Date format.
    // Used by: relative dates (@today-N) in scenario.js. Only needed because the systems of this example use different date formats.
    // Per system: yes (a setting of the user).
    DATE_FORMAT: "dd.mm.yyyy",

    // What: system-specific: no default, set in system_parameters\<SID>\global.js. Hours between UTC and the SAP system time (the date columns of some lists show it, e.g. "System Time (UTC+3)").
    // Find: compare a time shown by SAP with the TimeUtc line in the CAPTURE section of a screen dump taken at the same moment; round to whole hours.
    // Used by: relative dates (@today-N) in scenario.js. Only needed because the systems of this example are in different time zones.
    // Per system: yes.
    UTC_OFFSET: "+1",

    // What: system-specific: no default, set in system_parameters\<SID>\global.js. Host name of the SOURCE system of the copy; must not appear in RFC groups, logon groups or background control objects.
    // Find: not in SAP of the new system: ask the team that did the copy.
    // Used by: rz12\check.js ("no leftovers of the source host"). A check against an invented host proves nothing: use CHANGE_ME until it is known.
    // Per system: ask.
    SOURCE_HOST: "srchost01"
};
