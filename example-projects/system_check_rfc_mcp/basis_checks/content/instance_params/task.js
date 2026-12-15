// content\instance_params\task.js - DESCRIPTOR of the task (data only; the code is in run.js). Read this first.
var TASK = {
    ID: "instance_params",
    TITLE: "Profile parameters of the running instance",
    DESCRIPTION: "Lists every profile parameter of the application server the logon runs on, as that running instance reports them (the view of report RSPARAM): the value from its profile files and the default, as a basis for any analysis of profile parameters; information only, it judges no value.",

    PARAMS: [],

    FUNCTION_MODULES: [
        { NAME: "RFC_SYSTEM_INFO", ACCESS: "read", PURPOSE: "the name of the application server that answers" },
        { NAME: "PFL_GET_SERVER_PARAM_VALUES", ACCESS: "read", PURPOSE: "all profile parameters of this running instance with profile value and default" }
    ],

    DATASETS: [
        { ID: "context", TITLE: "Basis of this result", PRIMARY: true, COLUMNS: [
            { NAME: "ITEM", TITLE: "Item", TYPE: "text", MEANING: "Rule: how the status is decided. Assumptions and limits: what the check takes for granted and does not cover. Parameter ...: a value in effect. Time basis: the clock and zone of the times in the other datasets." },
            { NAME: "VALUE", TITLE: "Value", TYPE: "text", MEANING: "The text or value of the item." }
        ] },
        { ID: "parameters", TITLE: "Profile parameters", COLUMNS: [
            { NAME: "SERVER", TITLE: "Server", TYPE: "text", MEANING: "Application server the values were read from (RFCSI_EXPORT-RFCDEST)." },
            { NAME: "NAME", TITLE: "Parameter", TYPE: "text", MEANING: "Name of the profile parameter." },
            { NAME: "VALUE", TITLE: "Value", TYPE: "text", MEANING: "The profile value when the instance reports one, otherwise the default; variables such as $(SAPSYSTEMNAME) are already replaced." },
            { NAME: "SOURCE", TITLE: "Source", TYPE: "text", MEANING: "profile: the instance reports a profile value; default: it reports none and the default is shown." },
            { NAME: "PROFILE_VALUE", TITLE: "Profile value", TYPE: "text", MEANING: "The value the instance reports from its profiles (LONG_USER_VALUE, or USER_VALUE when that is empty); empty when none." },
            { NAME: "DEFAULT_VALUE", TITLE: "Default", TYPE: "text", MEANING: "The default the instance reports (DFL_VALUE), variables replaced." },
            { NAME: "STATUS", TITLE: "Status", TYPE: "text", MEANING: "STATUS as the function module returns it; on one sandbox 2 had no profile value, 3 had one, 1 had one and no default (start profile entries such as Execute_00); inferred from that sample, not documented." }
        ] }
    ],

    ASSUMPTIONS: [
        "The values are those of ONE application server: the one the RFC logon runs on. Other servers may have other values; they are not read.",
        "This is the view of the running instance (PFL_GET_SERVER_PARAM_VALUES, the values as report RSPARAM lists them, variables replaced). It can differ from the profiles stored in the database (task rz10_profiles) when a profile was changed but the instance was not restarted. Whether a value changed dynamically in RZ11 after the start is shown here is not verified.",
        "Values that differ between systems by nature (system id, host names, paths, instance number) are not filtered out."
    ],

    VERDICT: "OK when the parameters are read; never FINDINGS (information only); ERROR when a call fails."
};
