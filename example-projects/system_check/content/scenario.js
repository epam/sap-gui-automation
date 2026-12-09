// content\scenario.js - SAP system check example: six generic checks, one check against the live session (this instance), two evidence-only screens.
// The ONE scenario of this project (one working folder = one scenario). Steps run in the order of this list, top to bottom.
// Each step is a folder next to this file (run.js, config.js, optional check.js). A step has a pre-check / post-check only if it says so here;
// what is asserted is in <step>\check.js:
//   pre:  "skip"     the step is skipped when its pre-check passes ("already done"); judges the screen the PREVIOUS step left
//         "stop"     the scenario stops when the pre-check fails
//         "continue" only logged
//   post: "continue" a failed post-check is a finding: logged, the run goes on (the run result is FAILED at the end)
//         "stop"     a failed post-check stops the scenario
//   A post-check judges the screen the step itself ended on. Steps without pre/post are evidence only: the final screenshot and screen dump
//   are judged by a person.
// Number the steps in tens (// 10, // 20 ...) so a step can be inserted later (// 25).
// CONTENT file: identical on every system, NO system-specific values. A value in a {PLACEHOLDER} comes from the step's config.js (same on every
// system, or a language default such as EMPTY_LIST_TEXT in smq1\config.js), is built in from the live session ({SYSTEM_ID} {CLIENT} {USER}
// {LANGUAGE} {SERVER}), or - only if it is system-specific - from the system parameters. Run (double-click engine\runner.js, or):
//   cscript //nologo engine\runner.js
//
// Values the system parameters must supply: none. Nothing in this project is system-specific: the filters and the English texts are defaults in
// the steps' config.js, and rz12 uses {SERVER} and {SYSTEM_ID} (built in from the live session) and the instance list that sm51 reads from the system. So the project has no system_parameters
// folder and nothing is adjusted per system. No dynamic dates are used, so DATE_FORMAT and UTC_OFFSET are not needed either.
var SCENARIO = {
    NAME: "system_check",
    REPORT: true,
    DESCRIPTION: "SAP system check example: no locks (sm12), no update requests (sm13), no qRFC entries (smq1, smq2), no error entries in the secure storage check (secstore), no red or expiring PSE entry (strust), only instances of this system in the RFC server groups (rz12, uses the instance list of sm51); instances (sm51) and license (slicense) are evidence for a person",
    PARAMS: {},
    STEPS: [
        // 10 - instances of this system: a person reads the screenshot (no check); the step also exports the instance names (INSTANCES) for rz12
        { step: "sm51" },
        // 20 - evidence only
        { step: "slicense" },
        // 30 - count pattern: filter in SAP with the step's parameters, then expect 0 rows (sm12\check.js)
        { step: "sm12", post: "continue" },
        // 40 - the SM13 list always exists: expect 0 rows (sm13\check.js)
        { step: "sm13", post: "continue" },
        // 50 - empty classic list: the text is English (the skill assumes an English logon); its recorded default is in smq1\config.js (smq1\check.js)
        { step: "smq1", post: "continue" },
        // 60 - the same for the inbound queues (smq2\check.js)
        { step: "smq2", post: "continue" },
        // 70 - runs the entry check of the secure storage (Check Entries, Execute) and expects no error (red) entry in its log; warnings are for a person (secstore\check.js)
        { step: "secstore", post: "continue" },
        // 80 - tree with a status per node: every folder is expanded and every node must have an OK status (tooltip) and no (Expiring) marker (strust\check.js, ASSUMES / LIMIT in its header)
        { step: "strust", post: "continue" },
        // 90 - every RFC server group entry must belong to an instance that sm51 listed (input INSTANCES, read from the system, nothing to configure) (rz12\check.js, ASSUMES / LIMIT in its header)
        { step: "rz12", post: "continue", input: { INSTANCES: "sm51.INSTANCES" } }
    ]
};
