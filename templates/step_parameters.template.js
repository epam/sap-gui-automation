// system_parameters\<SID>\{{NAME}}\config.js - OPTIONAL: values of ONE system for step {{NAME}} (the path mirrors content\{{NAME}}\config.js; check
// parameters are not separate: a check uses the parameters of its step). Create it only when a value of this step really differs on this system
// (kind "system-specific: no default, set in system_parameters\<SID>\global.js", or a "language default" for a system with another logon language).
// Only the values that differ from content\{{NAME}}\config.js and global.js.
// Every key must be declared in content\{{NAME}}\config.js (the runner warns about others). The file defines PARAMS (not CONFIG).
// Never put passwords or other secrets here.
var PARAMS = {
    // What / Find / Used by / Per system, as in global.template.js. Name the kind: system-specific, or "language default: ... another logon language".
    // PARAMETER_NAME: "value"
};
