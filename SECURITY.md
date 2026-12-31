# Security

## Report a problem

Please don't open a public issue. Use [Report a vulnerability](https://github.com/PNoile/Cally/security/advisories/new) on GitHub instead, which only the maintainer can see. Say what happens, how to repeat it, and which version you use.

Cally is a spare-time project, so a reply may take a few days. Only the newest release gets fixes.

## What Cally can and can't do

- It has no account, no telemetry and no network code. A content security policy keeps its page from contacting websites.
- It uses Microsoft Edge WebView2, a part of Windows that Microsoft updates. If WebView2 is missing, the installer downloads it from Microsoft.
- Pages are saved unencrypted in `%APPDATA%\app.cally.desktop`. Anyone who can use your Windows account can read them, so don't keep passwords in Cally.
- The page can only write its own save file, and `.md` files you chose in a Windows dialog.
- It installs for your account only and never asks for administrator rights.
- The installer isn't signed yet. Download it only from this repository's [releases](https://github.com/PNoile/Cally/releases), and compare its SHA-256 with the one listed there.
