// system_parameters\<SID>\global.js - OPTIONAL. Create this file only when at least one value really differs per system or per user
// (kind "system-specific: no default, set in system_parameters\<SID>\global.js", see below). A project with no such value has no
// system_parameters folder at all. Keep ONLY those values here: anything with a default belongs in the step's config.js.
//
// The folder is named after the system id and applies to every step and check that has / uses a parameter of the same name. The other
// files of the folder mirror content\: scenario.js (overrides for the scenario) and <step>\config.js (overrides for one step; see
// step_parameters.template.js); each only holds the values that differ.
// Priority: config.js < scenario PARAMS < step params < THIS FILE < <step>\config.js < scenario.js < command line.
// Never put passwords or other secrets here.
//
// The four kinds of value, in these words (every comment in the project names its kind):
//   built-in from the live session                 {SYSTEM_ID} {CLIENT} {USER} {LANGUAGE} {SERVER} in a check: no parameter, not here.
//   default in this config.js, same on every system   in the step's config.js (@fixed): not here.
//   language default: recorded dev logon-language text, override in system_parameters only if another logon language is used
//                                                   a text such as the empty-list text or a status tooltip: its default is in the step's
//                                                   config.js, declared there with the recorded text. Put it HERE only for a system that
//                                                   logs on in another language, and only that system's folder gets the entry.
//   system-specific: no default, set in system_parameters\<SID>\global.js (say how to find it)   this file.
//
// This file is the porting guide of the project: a person (or a later Claude session) who copies this folder to another system must
// be able to replace every value from the comments alone. Document EVERY entry with these four lines, in this order:
//   What        the kind (system-specific), what the value is, its format and the language it is in.
//   Find        how to get the value on a new system: where in SAP (a screen, a menu path), which saved screen dump section, or which person to ask.
//   Used by     the steps / checks that read it, so a wrong value can be traced.
//   Per system  yes = always differs per system or user | ask = a person must decide, it is not in SAP | test = a placeholder that must be replaced.
// A value that is not known yet is "CHANGE_ME" (never a made-up plausible value): /validate /strict reports every CHANGE_ME.
var PARAMS = {
    // What: system-specific: no default, set in system_parameters\<SID>\global.js. Date format of the SAP users who run the scripts (tokens dd mm yyyy).
    // Find: read any date on a screen of the logged-on user, or System > User Profile > Own Data > Defaults > Date format.
    // Used by: relative dates (@today-N) in scenario.js. Only needed when the date format differs between the systems the project runs on.
    // Per system: yes (a setting of the user).
    // DATE_FORMAT: "CHANGE_ME",

    // What: system-specific: no default, set in system_parameters\<SID>\global.js. Hours between UTC and the SAP system time, with sign, for example +1.
    // Find: compare a time shown by SAP with the TimeUtc line in the CAPTURE section of a screen dump taken at the same moment; round to whole hours.
    // Used by: relative dates (@today-N) in scenario.js. Only needed when the time zone differs between the systems the project runs on.
    // Per system: yes.
    // UTC_OFFSET: "CHANGE_ME",

    // One entry per system-specific value, each with the four lines above.
    // PARAMETER_NAME: "CHANGE_ME"
};
