// Parameters of st22\run.js (transaction st22, read-only).
// A value that is the same on every system ends its comment with @fixed: /strict does not ask the system parameters for it.
var CONFIG = {
    // SAP GUI connection index (0 = first open connection).
    CONNECTION_INDEX: 0,
    // SAP GUI session index inside the connection (0 = first session).
    SESSION_INDEX: 0,
    // Transaction entered in the command field (/n prefix = works from any screen).
    TRANSACTION: "/nst22",
    // Start of the dump date range, typed into the field S_DATUM-LOW in the user date format (no calendar). The date here is only a placeholder: scenario.js overrides it with a relative window,
    // params: { DATE_FROM: "@today-1" } (format from DATE_FORMAT, default dd.mm.yyyy).
    DATE_FROM: "01.11.2026",
    // End of the dump date range, typed into the field S_DATUM-HIGH in the user date format. Overridden by scenario.js, params: { DATE_TO: "@today" }.
    DATE_TO: "07.11.2026",
    // Start of the dump time range, hh:mm:ss (field S_UZEIT-LOW). default in this config.js, same on every system @fixed
    TIME_FROM: "00:00:00",
    // End of the dump time range, hh:mm:ss (field S_UZEIT-HIGH). 23:59:59 so that the whole last day is covered. default in this config.js, same on every system @fixed
    TIME_TO: "23:59:59",
    // User name filter (field S_UNAME-LOW). Empty string = all users. default in this config.js, same on every system @fixed
    USER_NAME: "",
    // {NO_DUMPS_TEXT} of check.js: the warning ST22 shows on the selection screen when no short dump matches. language default: English text recorded on the sandbox, same on every system (the skill assumes an English logon). @fixed
    NO_DUMPS_TEXT: "No short dumps match the selection criteria"
};
