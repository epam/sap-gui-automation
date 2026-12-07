// system_parameters\<SID>\<task>\config.js - values of ONE task that differ on this system only (folder names mirror content\).
// Other files with the same shape: system_parameters\<SID>\global.js (every task that has the name) and system_parameters\<SID>\scenario.js.
// The folder is chosen automatically for the system you log on to: the folder name is the system id (SID).
// Only values of kind "system-specific" belong here; a value that is the same everywhere is a default in task.js.
// File defines exactly: var PARAMS = {...};
var PARAMS = {
    // {{NAME}}: what it is, how to find the value on this system.
    {{NAME}}: {{value}}
};
