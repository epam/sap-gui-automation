<!--
Permission snippet for Claude Code, one tool. Fill the placeholders, show it to the user, add it only when they say yes. Delete this comment.
{{tool_folder}} is the absolute Windows path (backslashes), {{tool_folder_slash}} the same as //c/Users/... (drive letter, forward slashes) for the path rules.
Use PowerShell(...) if the assistant works through the PowerShell tool, Bash(...) if through Bash. The rule syntax below is taken from the Claude Code documentation but NOT yet proven for Windows paths: see "Check it once".
-->
# Permissions for the tool {{tool_name}} (Claude Code)

Where: `%USERPROFILE%\.claude\settings.json` (applies in every project, one tool per user) - merge these lists into `permissions`, do not replace the file.

```json
{
  "permissions": {
    "allow": [
      "PowerShell(cscript //nologo \"{{tool_folder}}\\engine\\runner.js\" /tool /in:\"{{tool_folder}}\\in\\*\")",
      "PowerShell(cscript //nologo \"{{tool_folder}}\\engine\\runner.js\" /tool /validate /in:\"{{tool_folder}}\\in\\*\")",
      "Edit({{tool_folder_slash}}/in/**)",
      "Read({{tool_folder_slash}}/**)"
    ],
    "deny": [
      "Edit({{tool_folder_slash}}/engine/**)",
      "Edit({{tool_folder_slash}}/content/**)",
      "Edit({{tool_folder_slash}}/system_parameters/**)"
    ]
  }
}
```

What it does: the assistant may start exactly the runner of this tool with an input file from `in\`, write input files there, and read the tool folder; it may not edit the published folders. A deny rule beats an allow rule in any settings file.

## What it does not do - say this to the user

- It is **not a guarantee**. An `Edit` deny stops the assistant's own edit and write actions and the redirects it can analyse; it does **not** stop a script from writing (the runner itself can write into the folder), and it does not stop other commands the user has allowed. A hard lock needs file permissions (for example `icacls`) or a separate user.
- A `*` in a command rule also matches `..`. Keep input files in `in\` and do not allow broader rules than these.
- Compound commands (`a && b`) are not covered by these rules and ask for approval, which is what you want.

## Check it once

The exact handling of quotes and backslashes inside command rules is not documented for Windows. Start the first call, approve it with "Yes, and don't ask again", open `/permissions`, and compare the saved rule with the one above; correct this file if they differ. Do the same for the path rules: the `//c/...` form follows the documented normalization of Windows paths but has not been confirmed with an example.
