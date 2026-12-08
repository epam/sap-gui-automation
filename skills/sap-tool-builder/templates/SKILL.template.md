<!--
Template of the thin Claude Code skill of one tool. Save it as SKILL.md in the tool folder; copy the folder named {{skill_name}} (only this file) to
%USERPROFILE%\.claude\skills\{{skill_name}}\SKILL.md only when the user says yes. The name is the tool name with "_" replaced by "-": lower case letters, digits and hyphens, at most 64 characters.
The description is what Claude Code uses to decide when to offer the tool: say what it answers and when, in the user's words. At most about 1000 characters. Delete this comment.
-->
---
name: {{skill_name}}
description: {{FOR_AI}} Use when {{the user's words: for example "the user asks whether the SAP system DEV has current problems, short dumps or failed queues"}}. Read-only tool for the SAP system(s) {{systems}}: it runs a prepared SAP automation and returns the result for analysis.
---

# {{skill_name}}

This is a prepared tool, not a procedure to improvise. Read `{{tool_folder}}\TOOL.md` completely and follow it exactly: it says which values you may set, the one command you may run, how to read the result, and what to tell the user.

Never change anything in `{{tool_folder}}` except writing input files into its `in\` folder.
