// content\scenario.js - add the dummy parameter test_param1 to the DEFAULT profile and to every instance profile (except ASCS) of the system.
// The ONE scenario of this project. Steps run in the order of this list, top to bottom, in the same SAP session.
//   pre "stop": the scenario stops when the pre-check fails (it judges the screen the PREVIOUS step left).
//   post "stop": a failed post-check stops the scenario (it judges the screen the step itself ended on).
// A check judges a whole step, not each profile of the loop: the checks here protect the start; what happens per profile is in rz10\run.js.
// CONTENT file: identical on every system, no system-specific values. The profile names come from the system itself (step 10).
//
// Values the system parameters must supply: none (this project has no system_parameters folder).
// Which profiles are changed: rz10_list\config.js (PROFILE_TYPES, PROFILE_SKIP). Test on one profile: runner.js rz10 PROFILES=DEFAULT
var SCENARIO = {
    NAME: "rz10_add_param",
    // After the run the runner starts content\report.js: report.html in the run folder (profiles, parameter value read back, SAP confirmation).
    REPORT: true,
    DESCRIPTION: "RZ10: add test_param1 to DEFAULT and to every instance profile except ASCS",
    STEPS: [
        // 10 - read-only: list the profiles of the system in the F4 hit list and export the ones to change (PROFILES)
        { step: "rz10_list", post: "stop" },
        // 20 - the change, once per exported profile; the pre-check makes sure step 10 left a clean RZ10 start screen
        { step: "rz10", pre: "stop", post: "stop", input: { PROFILES: "rz10_list.PROFILES" } }
    ]
};
