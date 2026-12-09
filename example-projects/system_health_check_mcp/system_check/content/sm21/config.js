// Parameters of sm21\run.js (transaction sm21).
var CONFIG = {
    // SAP GUI connection index (0 = first open connection).
    CONNECTION_INDEX: 0,
    // SAP GUI session index inside the connection (0 = first session).
    SESSION_INDEX: 0,
    // Transaction entered in the command field (/n prefix = works from any screen; added if the recording had none).
    TRANSACTION: "/nsm21",
    // Start date of the system log range, user date format (field DATE_FR). The date of the recording: scenario.js overrides it with a relative window (DATE_FROM: "@today-7").
    DATE_FROM: "05.11.2026",
    // Start time of the system log range, hh:mm:ss (field TIME_FR). @fixed
    TIME_FROM: "00:00:00",
    // End date of the system log range, user date format (field DATE_TO). The date of the recording: scenario.js overrides it (DATE_TO: "@today").
    DATE_TO: "12.11.2026",
    // End time of the system log range, hh:mm:ss (field TIME_TO). @fixed
    TIME_TO: "23:59:59",
    // Show only high severity messages (checkbox RB1). @fixed
    HIGH_SEVERITY_ONLY: true
};
