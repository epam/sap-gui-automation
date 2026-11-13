// Parameters of rz10\run.js (transaction RZ10): adds one dummy parameter to every profile of the list PROFILES (change, save, activate).
var CONFIG = {
    // SAP GUI connection index (0 = first open connection).
    CONNECTION_INDEX: 0,
    // SAP GUI session index inside the connection (0 = first session).
    SESSION_INDEX: 0,
    // Transaction entered in the command field.
    TRANSACTION: "/nrz10",
    // Profiles to change, as the names shown in the F4 hit list of RZ10. Filled at run time from the step rz10_list (scenario.js input);
    // for a single test: PROFILES=DEFAULT on the command line. system-specific: no default, comes from rz10_list at run time (nothing to set in system_parameters)
    PROFILES: [],
    // Name of the profile parameter that is created (field PARAMETER_INTERNAL-PARNAME). default in this config.js, same on every system @fixed
    PARAM_NAME: "test_param1",
    // Value of the parameter (field PARAMETER_INT_VALUES-PVALUE). default in this config.js, same on every system @fixed
    PARAM_VALUE: "test_value1"
};
